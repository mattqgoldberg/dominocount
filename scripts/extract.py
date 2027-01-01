"""Extract the optional single-tile benchmark from downloaded Parquet shards."""
import sys
from pathlib import Path
import pyarrow.parquet as pq

source, output = map(Path, sys.argv[1:3])
output.mkdir(exist_ok=True, parents=True)
index = 0
for shard in sorted(source.glob("train-*.parquet")):
    batches = pq.ParquetFile(shard).iter_batches(batch_size=20, columns=["pixel_values"])
    for batch in batches:
        for row in batch.to_pylist():
            (output / f"{index}.jpg").write_bytes(row["pixel_values"]["bytes"])
            index += 1
if index != 763:
    raise ValueError(f"Expected 763 photos, got {index}. Check the input dataset.")
