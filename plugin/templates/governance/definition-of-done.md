# Definition of Done

A Story is done only when it meets all of the following.

- [ ] The E2E tests of every Gherkin scenario of the Story pass
- [ ] The code was developed with TDD, all unit tests pass, and every kind of unit-test coverage the tool measures (line, branch, function, statement) is at or above the threshold (see `coverageThreshold` in scrum/config.json; the floor is 80%)
- [ ] Static analysis, formatting and type checks all pass
- [ ] Code review has no unresolved critical findings
- [ ] UI review passed (when the Story has UI pages)
- [ ] All constitution checks pass
- [ ] CI passes
- [ ] Architecture changes are written as IaC and deployed to the dev environment (confirmed in the final acceptance, after the Sprint branch is merged into the development branch)
- [ ] Documentation is in sync (API definition, DB design, ADRs, architecture diagram)
- [ ] Everything is committed to the Sprint branch
