"""Write only the cumulative long-recording counts needed by the board."""
import argparse
import itertools
import json
from pathlib import Path

import numpy as np


def build(run):
    plan = json.loads((run / "plan5.json").read_text())
    schedule = np.load(run / "private/schedule5.npy", mmap_mode="r", allow_pickle=False)
    steps = plan["epoch_steps"]
    if len(schedule) != steps * plan["epochs"]:
        raise ValueError("inconsistent schedule length")
    counts = None
    for offset in range(0, len(schedule), steps):
        block = schedule[offset : offset + steps]
        current = np.count_nonzero(block[..., 2] == 7, axis=(1, 2))
        if current.sum() != plan["epoch_long"] or (counts is not None and not np.array_equal(current, counts)):
            raise ValueError("the dashboard expects identical long-window counts per step each epoch")
        counts = current
    return list(itertools.accumulate(counts.tolist(), initial=0))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--output", type=Path, default=Path("visits.json"))
    args = parser.parse_args()
    args.output.write_text(json.dumps(build(args.run)) + "\n")
