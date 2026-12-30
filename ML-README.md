# One Nation, One Athlete | Replay reliability pilot

The target is agreement on one question. Was the camera-side wrist above its shoulder at the last visible frame of foot contact before take-off? A clear “no” is equally valid as a clear “yes”.

## Run locally with Python 3.10+

    python -m pip install numpy scikit-learn
    python train_review.py --demo

The synthetic check uses temporary files. It produces no deployable weights. For the pilot, keep the raw clips, CSVs and packets in a separate private directory outside source control. Copy the header from reviews.csv. Example row with invented values:

    A001,J001,packets/J001-30.bin,right,2400,no,no,no

1. Capture one person in a fixed side view. Have the host mark the last grounded frame before seeing any ratings. Record its milliseconds relative to the recording start and the anatomical side facing the camera. Use the same time origin for all variants. If contact cannot be marked, ask for another view and count the failure separately.
2. Use MediaPipe video mode. Pass ordered (timestamp_ms, points) pairs to motion_packet.encode with fps, width and height. Each list holds 33 (normalized x, normalized y, visibility) triples in MediaPipe order. Use None for missing points. Preserve the timestamps of missed frames. Write the returned bytes to the packet path relative to the CSV. See motion_packet.py for the format. The included scripts do not perform video capture or MediaPipe extraction.
3. Two independent reviewers rate the original video. A separate reviewer rates the replay without seeing the reference. If reusing reviewers, randomize order and separate sessions to reduce recall. Each vote is yes, no or unclear. Unresolved reference cases count as requiring more evidence. Keep repeated versions under the same athlete and globally unique attempt ID, one row per distinct packet.
4. Run the script with the private CSV path. The script overwrites its three named outputs beside the CSV, so use a new experiment folder for each run.

    python train_review.py reviews.csv

5. held_out.csv contains out-of-fold predictions for evaluation. Report error among accepted, coverage, raw counts, and ambiguity rates separately by frame rate and recording conditions. The fixed rule and 0.8 model threshold are starting points. Compare methods at similar coverage. For tuning, use inner training folds only and reserve new athletes for final confirmation.
6. ReplayModel.kt contains a final model refit on the entire dataset. Add your app's package declaration. Implement features() identically in Kotlin, on decoded points, including quantization and missing values. Pass the five features in the listed order. Use parity.csv to check scoring, then compare Kotlin feature values on the same files against held_out.csv. Never use parity.csv to estimate performance. A positive suggestion sends the replay to the coach. A low score prompts a clearer view or optional video. Keep a human override.

Do not use the model for athlete selection, diagnosis, skill ranking or proof of identity. Obtain consent for each use, restrict access and agree on deletion. No upload or app integration is performed by these scripts.
