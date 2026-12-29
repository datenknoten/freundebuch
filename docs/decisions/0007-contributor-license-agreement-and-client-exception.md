---
status: accepted
date: 2026-11-22
---

# Require a contributor license agreement and add an AGPL section 7 client exception

## Context and Problem Statement

All commits in this repository so far come from Tim Schumacher, plus the release and update bots
and Claude as author or co-author, apart from vendored third-party code under MIT and BSD
licenses (`apps/sabredav/vendor`, `apps/frontend/src/lib/editor/inline-preview`).
Tim can therefore still change the license alone. After the
first outside contribution without a contributor license agreement (CLA), every license change
needs the consent of that contributor.

The long-term goal is a hosted instance. There is no open core, no paid feature, and no dual
license. The repository and CI are on GitLab
([ADR 0005](./0005-host-repository-and-ci-on-gitlab.md)), so a CLA service for GitHub does not
fit.

Authors of integrations need certainty that a program that only talks to the API is not covered
by the AGPL. Both parts, the CLA and this certainty, must be in place before the public
announcement.

## Considered Options

* A CLA with a sublicense right, signed by a commit to `cla/signatures.yml` and checked by Danger
* A Developer Certificate of Origin (DCO, `Signed-off-by`)
* No CLA
* A CLA service: CLA assistant, CLA Assistant Lite, or EasyCLA

## Decision Outcome

Chosen option: "a CLA with a sublicense right, signed by a commit", because it is the only
option that keeps license changes open and works on GitLab. A DCO proves the origin of a
contribution but grants no sublicense right. Without a CLA, the first outside contribution
freezes the license. CLA assistant works only with GitHub, CLA Assistant Lite is a GitHub Action
and archived, and EasyCLA is made for Linux Foundation projects.

* The licensee is Tim Schumacher personally, not Datenknoten IT Solutions.
* The contributor grants a simple right of use (einfaches Nutzungsrecht) with the right to
  sublicense, not a copyright license. German copyright law permits only the grant of rights of
  use, not a transfer of the copyright (§ 29 Abs. 1 UrhG).
* German law governs the CLA, because the licensee lives in Germany. The text is English, and
  German legal terms in parentheses fix the meaning. The CLA has no venue clause, because a
  venue clause binds only merchants and legal entities (§ 38 ZPO). The adaptations to German
  law are:
  * § 31a UrhG: a grant for unknown types of use needs written form, and a commit is not
    written form. The CLA covers unknown types of use only as far as the law permits without
    written form.
  * § 32 Abs. 3 Satz 3 UrhG: the grant is free of charge, which matches the open source clause.
  * § 13 UrhG: the git history and the signature entry are sufficient attribution.
  * § 69b UrhG: the employer clause names the rule that the employer holds the economic rights
    to software that an employee writes in the course of the job.
  * §§ 521, 523, 524 BGB: the liability rules for a gift replace the US "AS IS" text. A
    contributor is liable for intent and gross negligence, and for defects only after
    fraudulent concealment.
  * A GDPR note covers the public signature file.
  * A severability clause (salvatorische Klausel).
* One CLA covers persons and companies. Its employer clause is based on section 4 of the Apache
  Individual CLA and names § 69b UrhG.
* A contributor signs with a commit that adds an entry to `cla/signatures.yml`, not with a
  checkbox in the merge request. The description of a merge request stays editable and applies
  to one merge request only. The commit is permanent and covers all later contributions.
* The `danger` job checks every commit author, committer and `Co-authored-by` address against the
  signature file, accepts only appended entries, and requires that each new entry is committed by
  an address that it lists. The exempt addresses (Tim, the bots, Claude) are kept in the rule
  (`packages/danger/src/rules/cla-signatures.ts`), not in the signature file.
* `LICENSE.md` gets a section 7 "Client Exception", modeled on the application exception of
  Twenty. A program that uses Freundebuch only through the HTTP API, the MCP server, CardDAV or
  CalDAV, or the vCard and iCalendar exports can use any license. The bundling clause of Twenty
  is left out, because Freundebuch publishes no SDK.
* Nobody did a legal review of the CLA or the exception. This is an explicit decision of Tim.
  Revisit it before any license change that relies on the CLA.

### Consequences

* Good, because license options stay open.
* Good, because clients of the HTTP API, the MCP server, and CardDAV/CalDAV get legal certainty.
* Bad, because first-time contributors have one extra step.
* Bad, because a maintainer must run every fork merge request pipeline in the parent project,
  or the CLA check does not run.
* Bad, because the license detection of GitLab and GitHub may no longer show "AGPL-3.0" because
  of the head in `LICENSE.md`.
* Neutral, because section 7 lets a fork remove the additional permission. It still applies to
  this repository.
* Neutral, because the SPDX `license` fields stay `AGPL-3.0-only`. No SPDX identifier exists
  for the exception.
