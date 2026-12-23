# AMRNetSim — project instructions for the final handoff

## Priority and scope
This is an undergraduate Computer Networks course project, repository
`zhkong923/amr-netsim`. Owner: 孔正浩. Presentation: 2026-12-25 (China time).
Read [final handoff](docs/final-handoff.md), [local acceptance plan](docs/final-local-acceptance.md),
[research roadmap](docs/research-roadmap.md), and [README](README.md) before changing anything.

**Phase: final acceptance and delivery, not open-ended R&D.** The five teacher
requirements and the independent dynamic-obstruction algorithm remain the
design anchors. No expansion into routing, full IEEE 802.11/TCP/IP, multipath
ray tracing, robot control, or new unrelated algorithms. Do not switch the
legacy MAC default or alter synthetic material coefficients to fit ns-3.

## Working rules
- Inspect `git status`, branch, current HEAD and existing changes before work.
  Preserve user edits and experimental records. Work on a short-lived branch
  or small reviewable commits; never force-push, reset, delete historical
  evidence, or commit secrets, build products or huge trace directories.
  Coordinate with the owner before merging if the repository changed.
- First audit current code/docs and reproduce tests; fix only demonstrated
  correctness, usability or delivery blockers. Add focused regression tests
  for fixes. If a check cannot run, mark it NOT RUN, with reason.
- Do not tune parameters against desired conclusions or invent results.
  Preserve failures, timeouts and model differences. Cite version, workload,
  seeds, host and exact commit. Do not pool runtimes from distinct machines.
- Core C++17 + CMake; Python standard library, HTML/JS loopback-only workbench.
  No GPU, ROS, ns-3 dependency for core; ns-3.41 is optional external reference.
- The local author's Ubuntu 24.04 computer is the final performance and browser
  acceptance environment. Server/CI tests establish regression correctness
  and separately labelled reference evidence, not local performance.
- Read the handoff evidence table before quoting numbers. Never claim a
  measured metal penetration coefficient, complete 802.11 compliance,
  universal scale or speedup over ns-3, worldwide novelty, or proven real
  robot safety. Optimized and reference geometry must yield the same network
  results. Distinguish geometry-work counts from actual runtime ratios.
- Stop after the acceptance deliverables in the handoff are complete; do not
  re-run the entire research matrix or keep adding features. No actual hardware
  RF measurement is available. Do not label simulated local-computer results
  as physical measurements.
- Report concise findings in Chinese: completed work, verified results,
  remaining blockers, exact commit and commands for owner. Do not announce
  v2.0 release/author acceptance before the owner completes local gates.
