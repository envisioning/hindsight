# Verify the 2018 radar

Save these public files under a scratch directory, keeping the paths after the host.

- [app/data/main.json](https://techradar.worldgovernmentsummit.org/app/data/main.json)
- [app/extras.json](https://techradar.worldgovernmentsummit.org/app/extras.json)
- [app/app.js](https://techradar.worldgovernmentsummit.org/app/app.js)

From the repository root run `node scripts/envisioning-2071/capture.mjs <directory> --check`. The check compares the entire edition, including the input hashes and source ID order. Omit the flag to print a candidate capture. Keep the original edition and D15 IDs if the publisher changes the files.
