// scrum CLI: skills and the user read and write the scrum/ directory through it.
// See `scrum help` for usage.
import fs from 'node:fs';
import path from 'node:path';
import {
  PROMOTION_WAYS, ScrumError, branchChain, parseBranchChain, appendEvent, files, findProjectRoot, readConfig, readJson, isInitialized, readState, relPath,
  requireInitialized, scrumDir, writeJson, writeState,
} from './lib/store.mjs';
import { validate } from './lib/schema.mjs';
import { initProject } from './lib/init.mjs';
import { estimateSetupStories, removeStory } from './lib/setup.mjs';
import { checkMockupApp } from './lib/mockups.mjs';
import { STORY_CHANGES, STORY_STEPS, STORY_TEMPLATES, addStory, coerceField, getStory, gherkinKeywordProblems, hasChecklist, needsGherkin, normalizeSteps, plannedSteps, requiredSteps, readBacklog, reorderBacklog, updateStory } from './lib/backlog.mjs';
import { addStoryToSprint, closeSprint, createSprint, getSprint, listSprints, updateSprint, velocityHistory } from './lib/sprints.mjs';
import { decideApproval, getApproval, listApprovals, requestApproval, waitApproval } from './lib/approvals.mjs';
import { addRule, markLlmChecked, pendingLlmChecks, readConstitution, removeRule, scanRange } from './lib/constitution.mjs';
import { checkTarget, classifyCommand, confirmationPrompts, hashPlan } from './lib/cloud.mjs';
import { buildStatus, computeNext, formatStatus } from './lib/status.mjs';

const HELP = `scrum - state management CLI of the Scrumkit plugin

  scrum init [--name <project name>] [--language <en|ja|zh-CN|...>] [--no-setup]
                         --language: the project language (default en); the setup Stories and the DoR / DoD are written in it (en, ja, zh-CN; otherwise in English)
                         --no-setup: an empty Backlog, without the setup Stories
  scrum status [--json]
  scrum next [--json]
  scrum validate

  scrum config get | branches | set <key>=<value>...   branches: the environment branches in order, and the promotion way
                         branches=<branch>[:<environment>],...   environment branches, development first, production last
                         promotion=pull-request|merge             how a change moves to the next environment branch
  scrum state get | set <key>=<value>...          key: phase / sprint / sprintStep / story / storyStep
  scrum migrate                                   give setup Stories without points their default
  scrum event --type <type> --message <text>

  scrum backlog list [--status <s>] [--json]
  scrum backlog add --title <t> [--summary <s>] [--persona <p>] [--activity <a>] [--release mvp|later]
  scrum backlog show <id>
  scrum backlog update <id> <key>=<value>...      list fields are comma-separated
                         changes=<behavior,logic,code,ui,db,api,cloud | none>   what the Story changes; its mandatory steps follow from it
                         steps=<mockup,design,iac,tdd,work,code-review,ui-review>   acceptance is always added
                         type=<template>                                        fills in changes and steps as a starting point
  scrum backlog templates                         the Story types and what each one fills in
  scrum backlog reorder <id>...                   the listed ids move to the front
  scrum backlog remove <id> --reason <why>        a Story not in a Sprint that nothing depends on; a setup Story only when the project can do without it
  scrum story start <id> | step <id> <step> | done <id> | reopen <id>

  scrum sprint create --goal <g> --stories <id,id> --deadline <YYYY-MM-DD>
  scrum sprint show [<n>] | list | velocity
  scrum sprint step <planning|implement|acceptance|retrospective>
  scrum sprint add <id>                           add a ready Story to the running Sprint
  scrum sprint close [--goal-achieved true|false] | abort

  scrum approval request --type <t> --title <t> [--summary <s>] [--artifact <path>]...
                         [--option <id>=<label>[=<artifact>]]... [--story <id>]
  scrum approval wait <id> [--timeout <seconds>]  wait until decided (no timeout: wait indefinitely); exit code 0=decided 3=still pending
  scrum approval decide <id> <approved|rejected> [--comment <c>] [--choice <optionId>]
  scrum approval list [--pending] | show <id>

  scrum constitution list | add --title <t> --rule <r> --check script|llm [--script <p>] [--applies-to <glob,glob>] [--rationale <r>]
  scrum constitution remove <id> | pending | checked [<base> [<head>]]   checked: the LLM check passed for the pending files (and the files changed in the range)
  scrum constitution scan <base> [<head>]   script violations, and files without a passed LLM check, among the files changed between two commits

  scrum env list | add --name <n> --kind dev|staging|prod --provider aws|azure|gcp|other [--account-id <id>] [--region <r>] [--profile <p>]
  scrum env set-iac <terraform|cdk|pulumi|...>
  scrum cloud classify --command <cmd>
  scrum cloud request --command <cmd> --env <name> --summary <s> [--cwd <dir the command runs in; default: the current one>] [--plan-file <p>] [--cost <estimated monthly cost>] [--high-risk] [--loss <what will be lost>]
`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      const value = next === undefined || next.startsWith('--') ? true : argv[++i];
      if (flags[key] === undefined) flags[key] = value;
      else flags[key] = [].concat(flags[key], value);
    } else positional.push(a);
  }
  return { positional, flags };
}

const list = (v) => (v === undefined || v === true ? [] : [].concat(v));
const csv = (v) => list(v).flatMap((s) => String(s).split(',')).map((s) => s.trim()).filter(Boolean);
const out = (data) => console.log(typeof data === 'string' ? data : JSON.stringify(data, null, 2));

function parseKv(pairs) {
  const result = {};
  for (const p of pairs) {
    const i = p.indexOf('=');
    if (i === -1) throw new ScrumError(`Expected key=value: ${p}`);
    result[p.slice(0, i)] = p.slice(i + 1);
  }
  return result;
}

function validateAll(root) {
  const base = scrumDir(root);
  const targets = [
    [files.config(root), 'config'],
    [files.state(root), 'state'],
    [files.backlog(root), 'backlog'],
    [files.storyMap(root), 'story-map'],
    [files.environments(root), 'environments'],
    [files.constitution(root), 'constitution'],
  ];
  for (const a of fs.existsSync(files.approvalsDir(root)) ? fs.readdirSync(files.approvalsDir(root)) : []) {
    if (a.endsWith('.json')) targets.push([path.join(files.approvalsDir(root), a), 'approval']);
  }
  const sprintsDir = path.join(base, 'sprints');
  for (const d of fs.existsSync(sprintsDir) ? fs.readdirSync(sprintsDir) : []) {
    for (const [name, schema] of [['sprint.json', 'sprint'], ['acceptance.json', 'acceptance'], ['report.json', 'report']]) {
      const f = path.join(sprintsDir, d, name);
      if (fs.existsSync(f)) targets.push([f, schema]);
    }
  }
  const problems = [];
  for (const [file, schema] of targets) {
    if (!fs.existsSync(file)) {
      problems.push(`${relPath(root, file)}: file not found`);
      continue;
    }
    try {
      for (const e of validate(schema, readJson(file))) problems.push(`${relPath(root, file)}: ${e}`);
    } catch (e) {
      problems.push(e.message);
    }
  }
  const backlog = readBacklog(root).items;
  problems.push(...checkMockupApp(root, new Set(backlog.map((i) => i.id)), (f) => relPath(root, f)));
  // Stories and their files
  for (const item of backlog) {
    if (!fs.existsSync(files.story(root, item.id))) problems.push(`${item.id}: missing scrum/backlog/stories/${item.id}.md`);
    const feature = files.feature(root, item.id);
    if (fs.existsSync(feature)) {
      for (const p of gherkinKeywordProblems(fs.readFileSync(feature, 'utf8'))) problems.push(`${relPath(root, feature)}: ${p}`);
    } else if (item.status !== 'draft') {
      if (needsGherkin(item)) problems.push(`${item.id}: missing scrum/backlog/features/${item.id}.feature`);
      else if (!hasChecklist(fs.existsSync(files.story(root, item.id)) ? fs.readFileSync(files.story(root, item.id), 'utf8') : '')) problems.push(`${item.id}: no acceptance criteria (a checklist in scrum/backlog/stories/${item.id}.md, or Gherkin)`);
    }
    // A plan that lacks a step its changes make mandatory was edited by hand
    if (item.steps?.length && item.changes) {
      const lacking = requiredSteps(item.changes).filter((s) => !item.steps.includes(s));
      if (lacking.length) problems.push(`${item.id}: its changes (${item.changes.join(', ') || 'none'}) need the steps: ${lacking.join(', ')}`);
    }
  }
  // An activity names a happy path of the map; the happy path Story of a step is one of the step's Stories, is in the MVP, and its activity is part of a happy path
  const byId = new Map(backlog.map((i) => [i.id, i]));
  let map = null;
  try { map = fs.existsSync(files.storyMap(root)) ? readJson(files.storyMap(root)) : null; } catch { /* reported above */ }
  const mapFile = relPath(root, files.storyMap(root));
  const pathIds = (Array.isArray(map?.happyPaths) ? map.happyPaths : []).map((p) => p?.id).filter((id) => typeof id === 'string');
  for (const id of new Set(pathIds.filter((id, i) => pathIds.indexOf(id) !== i))) problems.push(`${mapFile}: two happy paths have the id "${id}"`);
  for (const a of Array.isArray(map?.activities) ? map.activities : []) {
    const inPath = typeof a?.happyPath === 'string';
    if (inPath && !pathIds.includes(a.happyPath)) problems.push(`${mapFile}: activity "${a.id}": happyPath "${a.happyPath}" is not one of the happy paths of the map`);
    for (const st of Array.isArray(a?.steps) ? a.steps : []) {
      const where = `${mapFile}: step "${st?.id}" of activity "${a.id}"`;
      const stories = Array.isArray(st?.stories) ? st.stories : [];
      const follows = st?.follows && typeof st.follows === 'object' ? st.follows : {};
      for (const [story, after] of Object.entries(follows)) {
        if (!stories.includes(story)) problems.push(`${where}: follows names ${story}, which is not one of the step's stories`);
        else if (!stories.includes(after)) problems.push(`${where}: ${story} follows ${after}, which is not one of the step's stories`);
        else if (story === st.happyStory) problems.push(`${where}: ${story} is the happyStory of the step, so it follows no other Story`);
        else {
          // Up the chain from the Story: it must not come back to it
          let at = after;
          for (let n = 0; at !== story && typeof follows[at] === 'string' && n <= stories.length; n++) at = follows[at];
          if (at === story || typeof follows[at] === 'string') problems.push(`${where}: ${story} follows itself${after === story ? '' : ` (through ${after})`}`);
        }
      }
      if (typeof st?.happyStory !== 'string') continue;
      if (!Array.isArray(st.stories) || !st.stories.includes(st.happyStory)) problems.push(`${where}: happyStory ${st.happyStory} is not one of the step's stories`);
      else if (byId.get(st.happyStory)?.release === 'later') problems.push(`${where}: happyStory ${st.happyStory} is for a later release; the happy path is in the MVP`);
      else if (pathIds.length && !inPath) problems.push(`${where}: has a happyStory, but its activity is part of no happy path`);
    }
  }
  return { checked: targets.length, problems };
}

const SPRINT_STATUS_BY_STEP = { planning: 'planning', implement: 'active', acceptance: 'acceptance', retrospective: 'retrospective' };

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [cmd, sub, ...rest] = positional;
  const root = findProjectRoot();

  if (!cmd || cmd === 'help' || flags.help) return out(HELP);
  if (cmd === 'init') {
    if (flags.language !== undefined && (typeof flags.language !== 'string' || !flags.language.trim())) throw new ScrumError('--language requires a language, such as en, ja or zh-CN');
    const language = flags.language?.trim();
    const r = initProject(root, { name: typeof flags.name === 'string' ? flags.name : undefined, language, setup: !flags['no-setup'] });
    const current = readConfig(root).language;
    if (language && current !== language) console.error(`Note: this project already has the language ${current}, which was kept. To change it: scrum config set language=${language}`);
    return out(r.created.length ? `Initialized: ${r.root}\nCreated files:\n  ${r.created.join('\n  ')}` : `Already initialized: ${r.root}`);
  }
  // Setup Stories of an older version have 0 points: estimate the ones still in the Backlog before anything plans with them
  if (isInitialized(root) && ['status', 'next', 'backlog', 'sprint', 'story'].includes(cmd)) {
    const estimated = estimateSetupStories(root);
    if (estimated.length) console.error(`Note: setup Stories now have points. The ones in the Backlog got their default estimate: ${estimated.map((i) => `${i.id} ${i.points}pt`).join(', ')}.`);
  }
  if (cmd === 'status') {
    const s = buildStatus(root);
    return out(flags.json ? s : formatStatus(s));
  }
  if (cmd === 'next') {
    const n = computeNext(root);
    return out(flags.json ? n : `${n.reason}${n.skill ? `\n-> /scrumkit:${n.skill}${n.delegate && n.delegate !== n.skill ? ` (which calls ${n.delegate})` : ''}` : ''}`);
  }
  if (cmd === 'cloud' && sub === 'classify') return out(classifyCommand(String(flags.command ?? '')));

  requireInitialized(root);
  if (cmd === 'migrate') {
    const estimated = estimateSetupStories(root);
    return out(estimated.length ? `Setup Stories now have points:\n  ${estimated.map((i) => `${i.id} ${i.title}: ${i.points}pt`).join('\n  ')}` : 'Nothing to migrate');
  }

  switch (cmd) {
    case 'validate': {
      const r = validateAll(root);
      if (r.problems.length) {
        out(`Found ${r.problems.length} problem(s):\n  - ${r.problems.join('\n  - ')}`);
        process.exitCode = 1;
      } else out(`Checked ${r.checked} file(s); no problems`);
      return;
    }
    case 'config': {
      const config = readConfig(root);
      if (sub === 'branches') return out({ branches: branchChain(config), promotion: config.promotion ?? 'pull-request' });
      if (sub === 'set') {
        for (const [k, v] of Object.entries(parseKv(rest))) {
          if (k === 'coverageThreshold') {
            const n = Number(v);
            if (Number.isNaN(n) || n < 80 || n > 100) throw new ScrumError('coverageThreshold must be between 80 and 100 (80 is the floor and cannot be lowered)');
            config[k] = n;
          } else if (['hasUi', 'usesCloud', 'useClaudeMd'].includes(k)) config[k] = v === 'null' ? null : v === 'true';
          else if (['projectName', 'language'].includes(k)) config[k] = v;
          else if (k === 'branches') {
            config.branches = parseBranchChain(v);
            delete config.mainBranch;
          } else if (k === 'promotion') {
            if (!PROMOTION_WAYS.includes(v)) throw new ScrumError(`promotion must be one of: ${PROMOTION_WAYS.join(', ')}`);
            config.promotion = v;
          } else if (k === 'mainBranch') throw new ScrumError('mainBranch is replaced by branches: scrum config set branches=dev:dev,test:test,main:prod');
          else if (k === 'uiLibrary') config[k] = v === 'null' || v === '' ? null : v;
          else throw new ScrumError(`Field cannot be changed: ${k}`);
        }
        writeJson(files.config(root), config, 'config');
      }
      return out(config);
    }
    case 'state': {
      const state = readState(root);
      if (sub === 'set') {
        for (const [k, v] of Object.entries(parseKv(rest))) {
          if (!['phase', 'sprint', 'sprintStep', 'story', 'storyStep'].includes(k)) throw new ScrumError(`Field cannot be changed: ${k}`);
          state[k] = v === 'null' || v === '' ? null : k === 'sprint' ? Number(v) : v;
        }
        writeState(root, state);
      }
      return out(state);
    }
    case 'event': {
      if (typeof flags.message !== 'string') throw new ScrumError('event requires --message');
      return out(appendEvent(root, { type: typeof flags.type === 'string' ? flags.type : 'note', message: flags.message }));
    }
    case 'backlog': {
      if (sub === 'add') {
        return out(addStory(root, {
          title: flags.title, summary: flags.summary === true ? '' : flags.summary,
          persona: flags.persona ?? null, activity: flags.activity ?? null, release: flags.release ?? 'mvp',
        }));
      }
      if (sub === 'show') {
        const item = getStory(root, rest[0]);
        const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
        return out({ ...item, story: read(files.story(root, item.id)), feature: read(files.feature(root, item.id)) });
      }
      if (sub === 'update') {
        const [id, ...pairs] = rest;
        const changes = Object.fromEntries(Object.entries(parseKv(pairs)).map(([k, v]) => [k, coerceField(k, v)]));
        return out(updateStory(root, id, changes));
      }
      if (sub === 'templates') {
        return out({
          changes: STORY_CHANGES,
          templates: Object.fromEntries(Object.entries(STORY_TEMPLATES).map(([name, t]) => {
            const changes = t.changes.length ? coerceField('changes', t.changes.join(',')) : [];
            return [name, { description: t.description, changes, steps: normalizeSteps(t.steps, changes), criteria: t.criteria }];
          })),
        });
      }
      if (sub === 'remove') return out(removeStory(root, rest[0], { reason: flags.reason }));
      if (sub === 'reorder') return out(reorderBacklog(root, rest).map((i) => i.id));
      const items = readBacklog(root).items.filter((i) => typeof flags.status !== 'string' || i.status === flags.status);
      if (flags.json) return out(items);
      return out(items.length ? items.map((i, n) => `${String(n + 1).padStart(2)}. ${i.id} [${i.status}]${i.points != null ? ` ${i.points}pt` : ''}${i.sprint != null ? ` Sprint${i.sprint}` : ''}${i.key ? ' (setup)' : ''} ${i.title}`).join('\n') : '(empty)');
    }
    case 'story': {
      const id = rest[0];
      const state = readState(root);
      if (sub === 'start') {
        const item = getStory(root, id);
        if (!['planned', 'in_progress'].includes(item.status)) throw new ScrumError(`${id} has status ${item.status}; only a Story pulled into a Sprint can be started`);
        updateStory(root, id, { status: 'in_progress' });
        Object.assign(state, { story: id, storyStep: null, sprintStep: 'implement' });
        writeState(root, state);
        updateSprint(root, item.sprint, { status: 'active' });
        return out(getStory(root, id));
      }
      if (sub === 'step') {
        const step = rest[1];
        if (!STORY_STEPS.includes(step)) throw new ScrumError(`step must be one of: ${STORY_STEPS.join(' / ')}`);
        const story = getStory(root, id);
        const planned = plannedSteps(story);
        if (!planned.includes(step)) {
          throw new ScrumError(`${step} is not one of ${id}'s steps (${planned.join(' / ')}). If the Story turns out to need it, add it first: scrum backlog update ${id} steps=${normalizeSteps([...planned, step], story.changes).join(',')}`);
        }
        updateStory(root, id, { step });
        Object.assign(state, { story: id, storyStep: step });
        writeState(root, state);
        appendEvent(root, { type: 'story.step', story: id, step, message: `${id}: ${step}` });
        return out(getStory(root, id));
      }
      if (sub === 'done') {
        updateStory(root, id, { status: 'done', step: null });
        if (state.story === id) Object.assign(state, { story: null, storyStep: null });
        writeState(root, state);
        return out(getStory(root, id));
      }
      if (sub === 'reopen') {
        // Acceptance failed: back to implementation
        updateStory(root, id, { status: 'in_progress', step: 'tdd' });
        Object.assign(state, { story: id, storyStep: 'tdd', sprintStep: 'implement' });
        writeState(root, state);
        appendEvent(root, { type: 'story.reopened', story: id, message: `${id} failed acceptance; back to implementation` });
        return out(getStory(root, id));
      }
      throw new ScrumError('story subcommands: start / step / done / reopen');
    }
    case 'sprint': {
      const state = readState(root);
      const current = () => {
        if (state.sprint == null) throw new ScrumError('There is no Sprint in progress');
        return state.sprint;
      };
      if (sub === 'create') return out(createSprint(root, { goal: flags.goal, stories: csv(flags.stories), deadline: flags.deadline }));
      if (sub === 'list') return out(listSprints(root));
      if (sub === 'velocity') return out(velocityHistory(root));
      if (sub === 'step') {
        const step = rest[0];
        if (!SPRINT_STATUS_BY_STEP[step]) throw new ScrumError(`step must be one of: ${Object.keys(SPRINT_STATUS_BY_STEP).join(' / ')}`);
        const n = current();
        updateSprint(root, n, { status: SPRINT_STATUS_BY_STEP[step] });
        Object.assign(state, { sprintStep: step, ...(step === 'implement' ? {} : { story: null, storyStep: null }) });
        writeState(root, state);
        appendEvent(root, { type: 'sprint.step', sprint: n, step, message: `Sprint ${n}: ${step}` });
        return out(getSprint(root, n));
      }
      if (sub === 'close') {
        const g = flags['goal-achieved'];
        return out(closeSprint(root, current(), { goalAchieved: g === undefined ? null : g === 'true' || g === true }));
      }
      if (sub === 'add') return out(addStoryToSprint(root, current(), rest[0]));
      if (sub === 'abort') return out(closeSprint(root, current(), { aborted: true }));
      return out(getSprint(root, rest[0] ? Number(rest[0]) : current()));
    }
    case 'approval': {
      if (sub === 'request') {
        const options = list(flags.option).map((o) => {
          const [id, label, artifact] = String(o).split('=');
          if (!id || !label) throw new ScrumError(`--option must be id=label[=artifact]: ${o}`);
          return artifact ? { id, label, artifact: relPath(root, artifact) } : { id, label };
        });
        return out(requestApproval(root, {
          type: flags.type, title: flags.title, summary: flags.summary === true ? '' : flags.summary,
          artifacts: list(flags.artifact), options, story: typeof flags.story === 'string' ? flags.story : undefined,
        }));
      }
      if (sub === 'wait') {
        const timeout = flags.timeout === undefined ? null : Number(flags.timeout);
        if (timeout !== null && !(timeout >= 0)) throw new ScrumError(`--timeout must be a number of seconds: ${flags.timeout}`);
        const a = await waitApproval(root, rest[0], timeout);
        out(a);
        if (a.status === 'pending') process.exitCode = 3;
        return;
      }
      if (sub === 'decide') {
        return out(decideApproval(root, rest[0], rest[1], {
          comment: typeof flags.comment === 'string' ? flags.comment : '',
          choice: typeof flags.choice === 'string' ? flags.choice : null,
          // Only the dashboard records a decision as made there; from the command line it is always the chat.
          via: 'chat',
        }));
      }
      if (sub === 'show') return out(getApproval(root, rest[0]));
      const all = listApprovals(root, flags.pending ? { status: 'pending' } : {});
      if (flags.json) return out(all);
      return out(all.length ? all.map((a) => `${a.id} [${a.status}] (${a.type}) ${a.title}`).join('\n') : '(none)');
    }
    case 'constitution': {
      if (sub === 'add') {
        return out(addRule(root, {
          title: flags.title, rule: flags.rule, check: flags.check, script: typeof flags.script === 'string' ? flags.script : undefined,
          appliesTo: csv(flags['applies-to']), rationale: typeof flags.rationale === 'string' ? flags.rationale : '',
        }));
      }
      if (sub === 'remove') {
        removeRule(root, rest[0]);
        return out(`Removed ${rest[0]}`);
      }
      if (sub === 'pending') {
        const p = pendingLlmChecks(root);
        return out(p.items.map((x) => ({ id: x.rule.id, title: x.rule.title, rule: x.rule.rule, files: x.files })));
      }
      if (sub === 'scan') {
        if (!rest[0]) throw new ScrumError('constitution scan requires <base>');
        const r = scanRange(root, rest[0], rest[1]);
        return out({ ...r, unchecked: r.unchecked.map((x) => ({ id: x.rule.id, title: x.rule.title, rule: x.rule.rule, files: x.files })) });
      }
      if (sub === 'checked') {
        markLlmChecked(root, rest[0], rest[1]);
        appendEvent(root, { type: 'constitution.checked', message: 'Constitution LLM check passed' });
        return out('Recorded: LLM check passed');
      }
      return out(readConstitution(root).rules);
    }
    case 'env': {
      const envs = readJson(files.environments(root));
      if (sub === 'add') {
        const entry = {
          name: flags.name, kind: flags.kind, provider: flags.provider,
          accountId: typeof flags['account-id'] === 'string' ? flags['account-id'] : null,
          region: typeof flags.region === 'string' ? flags.region : null,
          profile: typeof flags.profile === 'string' ? flags.profile : null,
        };
        if (typeof entry.name !== 'string') throw new ScrumError('env add requires --name');
        envs.environments = envs.environments.filter((e) => e.name !== entry.name).concat(entry);
        writeJson(files.environments(root), envs, 'environments');
        const shared = envs.environments.filter((e) => e.name !== entry.name && entry.accountId && e.accountId === entry.accountId && e.provider === entry.provider);
        if (shared.length) {
          const all = [entry, ...shared];
          const prod = all.filter((e) => e.kind === 'prod').map((e) => e.name);
          console.error(
            prod.length
              ? `Warning: account ${entry.accountId} is shared by ${all.map((e) => e.name).join(', ')}, and ${prod.join(', ')} is production: no environment in this account can be changed locally. Give production its own account.`
              : `Warning: account ${entry.accountId} is shared by ${all.map((e) => e.name).join(', ')}. The cloud safety gate tells them apart only by the environment name in each command; a command that names none of them is treated as high-risk. Tell the user what sharing an account means (see "Environments that share an account" in the iac skill) and record the decision in an ADR.`,
          );
        }
      } else if (sub === 'set-iac') {
        envs.iac = rest[0] ?? null;
        writeJson(files.environments(root), envs, 'environments');
      }
      return out(envs);
    }
    case 'cloud': {
      if (sub !== 'request') throw new ScrumError('cloud subcommands: classify / request');
      const command = typeof flags.command === 'string' ? flags.command.trim() : '';
      if (!command) throw new ScrumError('cloud request requires --command (the exact command that will be run afterwards)');
      const c = classifyCommand(command);
      if (!c.gated) throw new ScrumError('This command is not gated by the cloud safety gate (read-only operations can run directly)');
      const envs = readJson(files.environments(root)).environments;
      const env = envs.find((e) => e.name === flags.env);
      if (!env) throw new ScrumError(`Environment not registered: ${flags.env}. Register it with scrum env add first`);
      if (env.kind === 'prod') throw new ScrumError('The agent never changes the production environment: its application is released through CI/CD, and its infrastructure is applied by the user in their own terminal (see "Production" in the iac skill)');
      if (typeof flags.summary !== 'string') throw new ScrumError('cloud request requires --summary (summary of the change plan: which resources are created / modified / deleted)');
      // Refuse before the user is asked: the command would fail at its prompt and use up the approval
      const prompts = confirmationPrompts(command);
      if (prompts.length) {
        throw new ScrumError(`The command would stop at a confirmation prompt that cannot be answered here, and the approval would be used up. Add ${prompts.map((x) => `${x.flag} to ${x.command}`).join(', ')} and request again; the user's approval takes the place of that prompt, so --summary must say which permissions and network rules change`);
      }
      let planFile = typeof flags['plan-file'] === 'string' ? flags['plan-file'] : c.planFile;
      if (c.requiresPlanFile && !planFile) throw new ScrumError('Save the change plan before applying. E.g. terraform plan -out=tfplan, then terraform apply tfplan');
      let planHash = null;
      if (planFile) {
        const abs = path.resolve(process.cwd(), planFile);
        if (!fs.existsSync(abs)) throw new ScrumError(`Change plan not found: ${planFile}`);
        planFile = abs;
        planHash = hashPlan(abs);
      }
      // The directory the command must run in, relative to the project root: the one it was requested from unless --cwd says otherwise
      const cwdAbs = path.resolve(process.cwd(), typeof flags.cwd === 'string' ? flags.cwd : '.');
      if (!fs.existsSync(cwdAbs) || !fs.statSync(cwdAbs).isDirectory()) throw new ScrumError(`--cwd is not a directory: ${flags.cwd}`);
      const cwd = path.relative(root, cwdAbs) || '.';
      if (cwd.startsWith('..') || path.isAbsolute(cwd)) throw new ScrumError(`--cwd must be inside the project: ${flags.cwd}`);
      // Environments that share an account cannot be told apart by the account check, so the command must name its own
      const target = checkTarget({ command, dir: cwd === '.' ? '' : cwd, env, envs });
      if (target.wrong.length) {
        throw new ScrumError(`The command names ${target.wrong.join(', ')}, not ${env.name}; they share account ${env.accountId}. Request the approval for the environment the command really changes`);
      }
      const reasons = [...c.reasons];
      if (!target.named) {
        reasons.push(`target environment not verified: the command does not name ${env.name}, and its account is shared with ${target.shared.join(', ')}`);
      }
      const risk = c.risk === 'high' || flags['high-risk'] || env.kind !== 'dev' || !target.named ? 'high' : 'change';
      if (risk === 'high' && typeof flags.loss !== 'string') {
        const hint = target.named ? '' : ` This counts as high-risk because the command does not name environment ${env.name} (shared account): put the environment name in the command (stack name, -c env=${env.name}, the var file, the directory) to have it treated as a normal change.`;
        throw new ScrumError(`A high-risk operation requires --loss describing what will be lost (if nothing, say "nothing" and explain why).${hint}`);
      }
      const approval = requestApproval(root, {
        type: 'cloud-change',
        title: `Cloud change (${env.name})`,
        summary: flags.summary,
        payload: {
          command, cwd, env: env.name, risk, reasons, planFile, planHash,
          cost: typeof flags.cost === 'string' ? flags.cost : null,
          loss: typeof flags.loss === 'string' ? flags.loss : null,
        },
      });
      return out(approval);
    }
    default:
      throw new ScrumError(`Unknown command: ${cmd}\n\n${HELP}`);
  }
}

main().catch((e) => {
  if (e instanceof ScrumError) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
  console.error(e);
  process.exit(2);
});
