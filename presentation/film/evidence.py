"""Generate film inputs from the frozen CSVs only. No simulator invocation."""
import csv
import json
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
DOC = HERE.parents[1] / 'docs'


def read(name):
    with (DOC / name).open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def select(rows, **criteria):
    row, = (r for r in rows if all(r[k] == v for k, v in criteria.items()))
    return row


comparison = (DOC / 'server-regression-f661b95/crossing.log').read_text()
assert 'delivery_mismatches=0,same_schedule=1' in comparison
trace = read('server-regression-f661b95/crossing-deliveries.csv')
assert [int(r['packet_id']) for r in trace] == list(range(41))
assert [r['packet_id'] for r in trace if r['outcome'] != 'received'] == ['18', '19', '20', '21']
events = [[int(r['tx_start_ns']) / 1e9, int(r['power_dbm']), r['outcome'] == 'received'] for r in trace]
author = read('author-final-20261224_010211_LhYQIc/binary_200/capacity.csv')
assert len(author) == 54 and all(r['status'] == 'pass' for r in author)
variants = ['index', 'witness_cache', 'witness_swept10_fast_shared_power']
times = []
for method in variants:
    block = {(r['seed'], r['repeat']): r for r in author
             if r['policy'] == 'local_ack' and r['variant'] == method}
    assert len(block) == 6
    if not times:
        baseline = block
    assert all(block[k]['fingerprint'] == r['fingerprint'] for k, r in baseline.items())
    samples = [float(block[k]['wall_ms']) for k in baseline]
    ratios = [float(baseline[k]['wall_ms']) / float(block[k]['wall_ms']) for k in baseline]
    times.append([median(samples) / 1000, median(ratios)])
ci = read('final-study-50856279423/summary.csv')
binary = select(ci, block='binary_500', variant=variants[-1], policy='local_ack')
material = [select(ci, block='material_500', policy=p) for p in ['broadcast', 'local_ack']]
assert [r['timeouts'] for r in material] == ['0', '3']
external = select(read('mac-study-run-51301242873/comparison.csv'),
                  model='dcf_matched7', case='hidden_sync', unicast='1')
assert external['seeds'] == '10' and external['attempt_cap'] == '7'
warehouse_log = (DOC / 'server-regression-f661b95/warehouse.log').read_text()
assert 'delivery_mismatches=0,same_schedule=1' in warehouse_log
warehouse_rows = list(csv.DictReader(warehouse_log.splitlines()[1:4]))
counts = ['received_copies', 'interference_copies', 'half_duplex_copies', 'weak_copies']
warehouse = [int(warehouse_rows[0][key]) for key in counts]
assert warehouse == [int(warehouse_rows[1][key]) for key in counts]
assert sum(warehouse) == 720 * 11 == int(warehouse_rows[0]['intended_copies'])
data = dict(events=events, times=times, warehouse=warehouse,
            completion=[r['passes'] + '/' + r['attempts'] for r in [binary, *material]],
            binary=[float(binary['median_local_' + k]) for k in ['pdr', 'timely']],
            paired=[[float(external[m + '_' + k]) for m in ['amr', 'ns3']] for k in ['pdr', 'timely']])
(HERE / 'src/data.json').write_text(json.dumps(data, indent=2) + '\n')
