# Definition of Done

A Story is done only when it meets all of the following. An item applies when the Story changes what the item is about; which items apply follows from what the Story changes, as stated when it was refined.

- [ ] Every acceptance criterion is met: the E2E tests of every Gherkin scenario of the Story pass, and every item of its checklist is verified
- [ ] Logic was developed with TDD, all unit tests pass, and every kind of unit-test coverage the tool measures (line, branch, function, statement) is at or above the threshold (see `coverageThreshold` in scrum/config.json; the floor is 80%)
- [ ] Static analysis, formatting and type checks all pass
- [ ] Code review has no unresolved critical findings (when the Story changes code)
- [ ] UI review passed (when the Story changes how pages look)
- [ ] All constitution checks pass
- [ ] CI passes, and the E2E tests of the Stories already done still pass
- [ ] Architecture changes are written as IaC and deployed to the dev environment
- [ ] Documentation is in sync (API definition, DB design, ADRs, architecture diagram)
- [ ] Everything is merged into the development branch, released to its environment, and the E2E tests pass there
