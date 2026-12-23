# Evidence provenance

- Initial run: [51294604372](https://github.com/zhkong923/amr-netsim/actions/runs/51294604372), source commit `79bc912c690f798686e562bcc09dac4f3f56a82b`, archive SHA-256 `223e8e601ec667f6751a36cf10cbeaa1e8c01c75511282c68114733744a0467d`.
- Extended run: [51295239744](https://github.com/zhkong923/amr-netsim/actions/runs/51295239744), source commit `6166c77a2cf84abbb9f04fd6c748a605a50e0222`, archive SHA-256 `607a60adf005686e8f88dcced1c2d3df7b66f19e0fb385e1d426e28137236248`.
- Both GitHub Actions jobs used ns-3.41 and passed 30 CTest tests.
- The downloaded archives were checked against these digests. The 40,000 records from the initial run match the corresponding records in the extended run exactly.
- The extended run covers 160 paired trials and 64,000 offered packet copies. `packets/` contains losslessly gzip-compressed original per-condition packet CSVs. `phy-starts.csv.gz` records PHY start times. `metrics.csv` and `initial-metrics.csv` preserve the respective run metrics; `summary.csv` is independently reconstructed from extended packet records by `scripts/audit_contention.py`.
- These are comparisons between simulation models, not physical measurements.
