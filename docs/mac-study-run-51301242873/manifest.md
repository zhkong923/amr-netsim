# Evidence provenance

[GitHub Actions run 51301242873](https://github.com/zhkong923/amr-netsim/actions/runs/51301242873), source commit `014c6e66feb2e101dafbc355fcffab8040e42578`, 31/31 CTest, actual ns-3.41. Original artifact 17649006999, SHA-256 `627db8fdd81d3d553620a17f6d89298c61f56148dda0c70c2ec8b4eec632a4c7` checked after download.

The aggregate and per-seed metrics and warehouse data are unchanged copies of the cloud outputs. Per-condition gzip files contain all 112,000 new packet records, losslessly partitioned by case/policy. An independent local rerun matched every AMR field for all 112,000 records and all warehouse fields except wall-clock runtime (80 trials). The legacy four-attempt AMR subset exactly matched the original archive (16,000 receiver outcomes and delays). Baseline native-reference data are preserved separately at [contention-run-51295239744](../contention-run-51295239744).

The matched limits are configured total short-frame failure caps, not a guarantee of identical 802.11 semantics. Simulated radio and geometry data are synthetic.
