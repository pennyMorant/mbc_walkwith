from multiprocessing import freeze_support

# Not ".cli": the Linux bundle starts this file by itself.
from sermon_studio.cli import main


if __name__ == "__main__":
    # The bundle also starts itself for the helpers of Python's multiprocessing.
    freeze_support()
    raise SystemExit(main())
