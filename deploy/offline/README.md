# Offline (air-gapped) bundle

To be built: a script that saves every image in `deploy/compose` with `docker save`,
together with the compose file and `.env.example`, into one archive that installs with
`docker load` and `docker compose up` on a machine with no internet.
