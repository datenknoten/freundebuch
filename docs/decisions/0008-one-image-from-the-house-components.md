---
status: accepted
date: 2026-12-30
---

# Publish one image, built by the house CI components

## Context and Problem Statement

Each release built six images (nginx, backend, mcp-server, sabredav,
osm-import, all-in-one) in a tag pipeline that the release job created over the
REST API, then signed them with cosign and attached SBOMs. The pipeline was
about 500 lines of local YAML, and the split images and the all-in-one image
drifted apart. The other datenknoten repositories include the CI/CD components
of `datenknoten/conventions`, whose `container-image` component builds one
multi-arch image per default-branch commit and tags it at release. Which shape
do we publish?

## Considered Options

* One all-in-one image, built by the house components
* The split images, built by local jobs next to the house components

## Decision Outcome

Chosen option: "One all-in-one image", because the all-in-one image already
held every process, the maintainer deploys one instance (ADR 0004), and local
jobs for six images would keep exactly the YAML that the components replace.

* `registry.gitlab.com/datenknoten/freundebuch:<version>` and `:latest` are the
  only release tags. `:main` is the unreleased build of the last `main` commit
  and the build cache.
* `docker-compose.prod.yml` runs one `app` service with a read-only root
  filesystem.
* The OSM import has no published image; compose builds it from the repository.
* The image receives its version as the build argument `VERSION`. Only the root
  `package.json` carries a version.

This supersedes the image part of
[ADR 0005](./0005-host-repository-and-ci-on-gitlab.md): image names, series
tags, cosign signatures, SBOMs and the tag pipeline, and the frontend tarball
of the GitLab release.

### Consequences

* Good, because the pipeline includes the components and adds only the checks
  that are specific to this project.
* Good, because self-hosters run one application container.
* Bad, because the images are no longer signed and carry no SBOM, and the
  series tags are gone. Self-hosters must take the new compose file once.
* Bad, because a change of one process rebuilds and ships the whole image.
