# AWS Certified Solutions Architect - Associate (SAA-C03) Reviewer

An unofficial browser-based study site for the AWS Certified Solutions Architect - Associate (SAA-C03) exam. Prepare with timed practice exams, domain drills, a 14-module study guide and 42 flashcards. Review explanations and AWS sources, with progress saved in your browser.

## Live site

[https://d30o4q9j8q2plm.cloudfront.net/](https://d30o4q9j8q2plm.cloudfront.net/) (AWS S3 + CloudFront)

## Features

- Short exam (10 questions, 20 minutes) and full exam (65 questions, 130 minutes) with a timer, pause, flags and keyboard shortcuts
- Untimed drills for each of the 4 exam domains
- Answer order shuffled for every exam
- A reload keeps the open exam: questions, answers, flags and clock
- Review of every past exam with the explanation and AWS source for each question
- Question sheet that marks every question as right, wrong or not seen, by exam task
- Study guide with 14 modules, one for each official exam task
- 42 flashcards with search, shuffle and mastery tracking
- Light (Paper) and dark (Ink) themes, from small phones to 4K monitors
- Progress saved in your browser. No account or backend

## Run locally

Open `index.html` directly, or serve the folder:

```powershell
python -m http.server 8081 --bind 127.0.0.1
```

Then visit `http://127.0.0.1:8081/`.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell, top bar and menu |
| `styles.css` | All styles, both themes and every screen size |
| `app.js` | Exams, scores, saving, review and pages |
| `data.js` | Questions, flashcards, modules and AWS links |
| `DESIGN.md` | The design rules |
| `PRODUCT.md` | What the app does and its limits |

## Production deployments

GitHub Actions deploys every update to `main`. [The workflow](.github/workflows/deploy-cloudfront.yml) uploads `index.html`, `styles.css`, `app.js` and `data.js` to S3, refreshes CloudFront, then checks that each live file matches `main`.

The GitHub environment `cloudfront-production` supplies `AWS_DEPLOY_ROLE_ARN`, `AWS_DEPLOY_REGION`, `AWS_SITE_BUCKET` and `AWS_CLOUDFRONT_DISTRIBUTION_ID`. The AWS role uses GitHub OIDC for temporary credentials, so no AWS keys are stored. It can only upload those four files and refresh this site's distribution. To add a site file, add it to `SITE_FILES` in the workflow and to the role's upload permission.

## About the 72% line

72% is a study benchmark used by this app. It is not an AWS scaled score. The real exam is scored from 100 to 1,000 and needs 720 to pass.

## Content note

This is an independent study aid. Practice questions are original and are **not** official AWS exam questions. AWS, Amazon Web Services, and related service names are trademarks of Amazon.com, Inc. or its affiliates.

Primary source: [Official AWS SAA-C03 Exam Guide](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html)
