# PRD-QCC-CW-01 — Circle Workspace & Dashboard QCC

**Version:** 0.2  
**Status:** Working baseline updated with user-confirmed editability rule; remaining workflow details still require validation  
**Release:** Release 1 — QCC  
**Updated:** 24 October 2026

## 1. Purpose
Define Circle Workspace behavior for Circle account users, including Circle profile, roster management, Risalah preparation, review feedback, and dashboard status. This document defines intended product behavior and does not claim that the frontend prototype already provides production persistence or security.

## 2. Scope
Included:
- Overview and next action
- Circle Profile & organizational governance
- Circle Leader, Facilitator, and additional member display/management
- Risalah 8-Step entry point
- Review & Feedback limited to permitted supervisory review information
- Prototype empty, loading, unavailable, read-only, and revision states

Excluded from this frontend-only task:
- Production authentication and authorization
- Supabase/database persistence
- Production submission/version workflow engine
- Judge scores, judge-only feedback, rankings, or confidential judging information

## 3. Roles and access boundaries
- Circle Workspace represents the shared QCC Circle account.
- Circle account manages authorized Circle/member data, prepares and submits Risalah, responds to revisions/resubmits, and views status, dates, and revision feedback.
- Circle account must never see judging scores or confidential judging information.
- Facilitator reviews and comments but does not directly edit the Circle-authored Risalah.
- Committee may edit Circle/participant data with audit trail in production.
- Frontend prototype restrictions are not a production security boundary; backend authorization is required before real data is used.

## 4. Circle profile and roster editability — user-confirmed rule

### 4.1 Core rule
**Circle profile fields and roster membership remain editable until the final Risalah submission has been completed.** The first submission or an intermediate review/approval does not, by itself, lock the Circle profile and roster under this rule.

### 4.2 Before first submission
- Circle account may edit its permitted registration fields and member roster.
- Permanent self-deletion of the registration is available only before the first submission, consistent with PRD-01.
- The Circle Leader is counted once in the total roster and cannot be added again as an additional member.
- Facilitator is displayed separately from the Circle roster.

### 4.3 After first submission but before final Risalah submission is completed
- Circle profile and roster remain editable according to the user-confirmed rule.
- Do not show a blanket “Locked (Post-Submission)” state solely because the first submission occurred.
- Permanent self-deletion is not available after the first submission.
- In production, edits that affect submitted registration data must be versioned/audited and must trigger the appropriate review consequences. The exact version invalidation and reapproval rules for these fields remain an open workflow detail and must not be invented by the frontend.
- During a revision, the Circle may correct and resubmit the Risalah. Profile/roster editability remains governed by whether the final Risalah submission has been completed, not by the Risalah tab's local UI state alone.

### 4.4 After final Risalah submission is completed
- Circle profile and roster become read-only for the Circle account.
- UI explains that the final submission is complete and post-final changes must be handled through the Committee process.
- No Circle self-delete/deactivation is permitted after first submission.
- The production workflow must define exactly which event marks “final submission completed” and how Committee-authorized post-final corrections are audited.

### 4.5 Important distinction
`registrationStatus = APPROVED` does not, by itself, mean the final Risalah submission has been completed. UI editability must be driven by an explicit workflow fact/permission such as `circleDataEditableUntilFinalSubmission`, not inferred from a generic registration approval label.

## 5. Roster rules
- Circle Leader appears separately and counts as one Circle member.
- Additional member count excludes the Circle Leader.
- Facilitator remains separate from Circle membership.
- Prevent duplicate employee selection and prevent adding the Circle Leader twice.
- Add/remove actions are allowed while Circle data remains editable.
- When locked after final submission, hide/disable add and remove actions and explain why.
- The exact eligibility, maximum/minimum member count, leader replacement, and cross-department rules must follow approved QCC policy; do not invent these rules.
- UI labels must distinguish “Additional members” from “Total Circle roster” to avoid inconsistent counts.

## 6. Circle Profile fields
- Circle Name
- Division
- Sub Division
- Department
- Circle Leader (displayed from selected employee master record)
- Facilitator (displayed separately)
- Department Head / sponsor (displayed according to approved registration data)
- Active QCC period, derived from Committee-configured active period rather than a user-editable field unless separately approved

Employee identity fields such as NIP, name, job title, and organizational placement come from the employee master and cannot be edited through the Circle Profile form.

## 7. Dashboard
Show:
- Circle identity and current workflow status
- Next action
- Risalah progress, once its formula is approved
- Program stages, deadlines, and key dates
- Permitted revision feedback

Do not show activity summary or judging results. Dates, people, comments, metrics, and workflow statuses in the prototype must be clearly labeled as demo data.

## 8. Risalah and Review & Feedback
- Risalah uses the official QCC 8-Step method; do not invent final field-level content without an approved Risalah specification.
- Circle authors edit their own Risalah content.
- Review & Feedback may show Facilitator, Department Head, and Committee feedback allowed by the workflow.
- Do not show judge scores, rankings, or confidential judge discussions.
- Revision and approval states must reflect the official workflow once implemented; frontend mock states are not official decisions.

## 9. Prototype state and data behavior
- Profile and roster changes update shared in-memory state across tabs during the current demo session.
- Changes are not persistent and may reset on refresh.
- Demo content must be identified as prototype data.
- Missing or invalid Circle identity must not display a different Circle automatically.
- The prototype must not claim that a change was saved to a server/database.

## 10. Acceptance criteria
1. Profile editing is available before final Risalah submission completion.
2. Roster add/remove is available before final Risalah submission completion.
3. First submission or intermediate approval alone does not automatically lock profile/roster.
4. Permanent self-deletion is available only before first submission.
5. After final Risalah submission completion, profile/roster actions are read-only and the reason is explained.
6. Registration `APPROVED` is not used as the sole lock condition.
7. Circle Leader is counted once; Facilitator remains outside the roster count.
8. Sidebar and Members page labels explain whether counts include the Circle Leader.
9. All demo updates remain in-memory and are identified as non-persistent.
10. Circle Workspace does not display judging scores or confidential judging data.
11. Missing/invalid Circle identity never loads another Circle's data.
12. Public pages and login/registration flows remain intact.

## 11. Open decisions before production workflow
- Define the authoritative event that marks the final Risalah submission as completed.
- Define whether profile/roster edits after an intermediate approval invalidate any existing registration approvals and which review stages must repeat.
- Define Committee process, audit fields, and permissions for post-final corrections.
- Define final membership eligibility, count limits, leader replacement, and cross-department rules.
- Define the official Risalah 8-Step field-level specification and progress formula.
- Define exact data/version semantics for edits made while a submission is under review.

## 12. Related baseline
- PRD-01 Product Architecture & Access Control AICON Management System v1.0 (agreed baseline; amended by the user-confirmed editability decision in this document)
- PRD-QCC-REG-01 QCC Circle Registration Specification v0.2 (draft)
- AICON Master PRD v1.0 Consolidated Working Baseline (working baseline)
