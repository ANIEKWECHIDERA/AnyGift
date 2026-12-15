# Task 6.1 local observations

[messaging-observations.json](messaging-observations.json) comes from an actual fifty-participant local event: real Auth identities, publication/registration, complete profiles, worker-generated atomic draw, protected discovery, fifty first sends, own history and read acknowledgements.

It contains aggregate RPC latency observations and planner node/index names only. There are no conversation/member/user/assignment IDs, message contents, contact details, session tokens, signing keys or OTPs.

The default planner is recorded separately from an explicitly test-local enable_seqscan=off probe that verifies index eligibility. The latter is not claimed as the default plan or a production benchmark. RPC durations include local HTTP/PostgreSQL authorisation and locking; account setup and matching setup are excluded. Results from this one Docker Desktop event do not certify production capacity or latency.

No chat frontend or new screenshots are part of this backend milestone. Prior Sprint5 screenshots/timing files are preserved; regression captures now go to ignored test-results directories.

Actual executed results, controlled historical/failure fixture disclosures, manual backend instructions and limitations are in [TASK_6_1_REPORT.md](../../docs/TASK_6_1_REPORT.md).
