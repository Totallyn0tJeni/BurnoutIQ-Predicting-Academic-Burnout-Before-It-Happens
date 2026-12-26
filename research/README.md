# Can the daily inputs predict burnout?

BurnoutIQ's score is a hand-written formula. Before replacing it with a model, I tested whether real survey data could teach a model anything about student stress.

## Test 1: a survey of 300 university students

**Data:** `data/academic-stress-sleep-survey.csv`, from Nawaz, S. (2026), *Academic Stress, Sleep Quality, and Lifestyle Factors Among University Students: A Cross-Sectional Dataset* (Version 1), Mendeley Data, https://doi.org/10.17632/srd3wmjd4r.1. Shared under the Creative Commons Attribution 4.0 licence. It is the `Data_cleaned.csv` file from the dataset's download, unchanged except for its name.

**What I did:** students rated their own current stress from 1 to 5. I used the four survey questions closest to BurnoutIQ's inputs: sleep hours, daily study hours, how often they feel overwhelmed by their workload, and a depression rating as a stand-in for mood (the survey has no mood question). Sleep and study hours are given as ranges, so each range became its middle value. A ridge linear regression model (`server/model.ts`) was checked with 5-fold cross-validation, which means every student's stress is predicted by a model that never saw that student.

Run it yourself with `npm run research:survey`.

**Result:**

| Measure | Result |
| --- | --- |
| Link between predicted and real stress (0 is none, 1 is perfect) | 0.04 |
| Model's average miss, on the 1 to 5 scale | 1.25 |
| Average miss from always guessing the average | 1.25 |

The model did no better than guessing the average. In this survey, sleep, study hours, workload and mood barely relate to how stressed students said they were. The survey's own notes say the same: its correlations are weak.

## Test 2: a survey of 3,000 university students (not used)

Paul, S. K., and others (2025), *University Student Stress Dataset* (Version 1), Mendeley Data, https://doi.org/10.17632/rc5htd5dfr.1, Creative Commons Attribution 4.0.

This survey has inputs much closer to BurnoutIQ's (study hours, assignment load, sleep hours, screen time). But its stress level was not answered by students: the authors worked it out with their own formula, described in the dataset's code folder. Study hours have almost no effect on it (a correlation of minus 0.02). A model trained on it scored well, but only because it was learning that formula back, so it wouldn't tell us anything real about burnout. Its data is not included here.

## What this means for BurnoutIQ

- The app keeps its hand-written score, and the read-me says plainly that its weights haven't been checked against data.
- The daily log now asks **"How drained do you feel?"** from 1 to 10. That is a real answer the model can learn from.
- After about a month of logs, run `npm run research:my-logs` while the app is running. It trains the same model on your own logs and says whether it predicts your rating better than the hand-written score.
