# Make a release

A release is a number on a commit of main, such as `v0.2.0`. Its images are the ones main already
built and tested. Nothing is built again.

1. Pick a commit on main whose checks are green and whose **Publish images to GHCR** run has finished.
   [Compose upgrade](../.github/workflows/upgrade.yml) must be green for it too. That runs once a day,
   so take the commit it last passed on, or start it on main under **Actions** and wait for it.
2. Choose the number. While we are below `v1.0.0`:
   - `v0.2.0` when an install has to do something by hand, or something works differently. List the
     manual steps under [Manual realm changes by release](upgrade.md#manual-realm-changes-by-release)
     first.
   - `v0.1.1` for everything else.
   - `v0.2.0-rc.1` to try a release before it counts. It is marked as a pre-release.
3. Tag the commit and push the tag.

   ```bash
   git tag v0.2.0 <commit>
   git push origin v0.2.0
   ```

The [Release workflow](../.github/workflows/release.yml) then adds the number to the API, web and
Keycloak images and writes the release page: the merged pull requests, the image digests and the
upgrade command. It stops without changing anything if the commit is not on main, CI or Compose
upgrade has not passed for it there, an image is missing, or the number already belongs to other
images. If only a check or an image was missing, run it again once it is there.

Never move or reuse a number. If a release is bad, fix it on main and make the next one.
