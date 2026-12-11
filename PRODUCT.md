# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Existing: a static site of four files, `index.html`, `styles.css`, `app.js` and `data.js`. No build step, no framework, no backend. Hosted on AWS S3 and CloudFront. All questions, cards and notes live in `data.js`.

## Users
People preparing for the AWS Certified Solutions Architect - Associate exam (SAA-C03), studying at their own pace.

## Product Purpose
Practise exam questions under time, learn which exam tasks are weak, then read or drill those tasks. The first thing a visitor should do is start or repeat a practice exam.

## Positioning
Original practice questions, notes and flashcards that each link to the AWS page they come from, running entirely in the browser. Sister site of AWS Cloud Practitioner Reviewer, with the same design and behavior.

## Operating Context
- Short exam: 10 questions, 20 minutes. Full exam: 65 questions, 130 minutes. Pause an exam to resume, finish, or discard the attempt.
- Domain drills: every question from one domain, with no clock.
- Review shows the correct answers, the explanation, the AWS source and saved flags, with filters for right, missed, and flagged questions.
- Sessions are long and reading-heavy. The exam has a running timer that keeps counting if the computer sleeps or the page reloads.

## Capabilities and Constraints
- 65 questions, 42 flashcards and 14 study modules, one module for each official exam task. Every total on screen is counted from `data.js`.
- The full exam takes 20, 17, 15 and 13 questions from domains 1 to 4, following the official weights (30, 26, 24 and 20%). With 65 questions in the bank, a full exam uses all of them.
- Every question is tagged with its task. Question IDs follow the order of the list in `data.js`, so add new questions at the end of the list.
- Options are shuffled for each exam and that order is saved with the result.
- Progress is stored in `localStorage` under `architectReviewSaaC03V1`: completed modules, mastered cards and the last 20 exams. Existing saved data must keep working. An open exam is kept in `sessionStorage`, so each tab has its own.
- 72% is the study benchmark used in the app. It is not an AWS scaled score. The real pass mark is 720 out of 1,000.
- Readiness, best score, accuracy and the exam counts use short and full exams. Domain drills only fill in the question sheet and the history.
- Never copy real exam questions or dumps. Every question, card and note needs an AWS source.
- No accounts, no server, no tracking.

## Brand Commitments
Name: AWS Solution Architect Associate Reviewer. Not affiliated with AWS, so no AWS logos or official service icons as branding.

## Evidence on Hand
The question bank, flashcards and module notes in `data.js`. There are no testimonials, user counts, pass rates or endorsements, and none may be invented.

## Product Principles
1. The exam comes first; everything else answers "what should I study next?"
2. Show the learner's real results, never an invented readiness figure.
3. Reading comfort beats decoration on questions and notes.
4. Keep the same design and behavior as AWS Cloud Practitioner Reviewer.

## Accessibility & Inclusion
Keyboard operable, visible focus, reduced-motion support and WCAG AA contrast, from 280px phones to 4K monitors.
