# PRD Amendment A-23 — Circle Profile & Roster Editability Until Final Risalah Submission

**Product:** AICON Management System  
**Applies to:** PRD-01 Product Architecture & Access Control; AICON Master PRD; PRD-QCC-REG-01; PRD-QCC-CW-01  
**Decision status:** User-confirmed product decision  
**Date:** 24 October 2026

## Decision
Circle Profile and Circle roster remain editable until the final Risalah submission has been completed. First submission or intermediate review/approval does not by itself lock the profile and roster. Once final Risalah submission is completed, Circle-side profile and roster editing becomes read-only. Permanent self-deletion remains available only before the first submission, consistent with the existing PRD-01 lifecycle rule.

## Clarification to earlier baseline language
The existing PRD-01 statement that participant data changes after first submission must be handled by Committee is superseded for Circle Profile and roster editability by this specific user-confirmed decision. This does not remove the requirement for audit/versioning or server-side authorization. Production workflow must define how edits during review affect prior approvals and which stages must repeat. Until that workflow is specified, do not invent automatic approval invalidation behavior in the frontend.

## UI implementation rule
- Use an explicit workflow permission/state indicating whether final Risalah submission has completed.
- Do not infer lock status from `registrationStatus = APPROVED` alone.
- Before final submission completion, show Edit Profile and Add/Remove Member controls.
- After final submission completion, hide/disable these controls and explain the locked state.
- Show Delete Draft only while registration is still pre-first-submission.
- Count Circle Leader once; show Facilitator separately.

## Remaining open decisions
1. Define the authoritative event/state that marks final Risalah submission complete.
2. Define review/version invalidation behavior for profile/roster changes made after first submission.
3. Define Committee post-final correction workflow and audit trail.
4. Confirm membership limits/eligibility and member-count labels.
