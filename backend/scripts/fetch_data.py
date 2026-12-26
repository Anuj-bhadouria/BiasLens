"""Download the public benchmark datasets into backend/data/raw/.

Datasets:
  - COMPAS Recidivism (ProPublica, 2016)
  - Adult Census Income (UCI ML Repository)

Note: backend/data/healthcare.json is committed directly in the repo.
"""

from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"

SOURCES = {
    RAW_DIR / "compas" / "compas-scores-two-years.csv": (
        "https://raw.githubusercontent.com/propublica/compas-analysis/master/compas-scores-two-years.csv"
    ),
    RAW_DIR / "adult" / "adult.data": (
        "https://archive.ics.uci.edu/ml/machine-learning-databases/adult/adult.data"
    ),
    RAW_DIR / "adult" / "adult.test": (
        "https://archive.ics.uci.edu/ml/machine-learning-databases/adult/adult.test"
    ),
}


def main() -> None:
    for dest, url in SOURCES.items():
        if dest.exists() and dest.stat().st_size > 0:
            print(f"[skip] {dest} already exists ({dest.stat().st_size:,} bytes)")
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f"[download] {url} -> {dest}")
        urllib.request.urlretrieve(url, dest)
        print(f"[done] {dest.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
