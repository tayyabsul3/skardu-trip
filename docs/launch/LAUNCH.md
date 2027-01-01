# Launch steps

1. Commit and push. A push to `main` also updates the live game on Render.
2. Make the repository public. Everything in its history becomes visible.
3. Settings > Pages > Source: GitHub Actions. Then run the **Website** workflow once.
4. Protect `main`: pull requests only, and the **Check** workflow must pass. A merge goes live by itself.
5. Turn on private vulnerability reporting and Discussions. Add the labels `place` and `help wanted` if they are missing.
6. Open the issues in [FIRST-ISSUES.md](FIRST-ISSUES.md).
7. Open the website in a private window and ride for a minute.
8. Publish the post in [LINKEDIN.md](LINKEDIN.md).

**Render limits:** the free server sleeps after 15 minutes and takes about a minute to wake. Its free traffic is reported to be 5 GB a month, which is roughly 800 first visits, so check the number on your Render dashboard. That is why the website's Play button uses the copy on GitHub Pages. Only rides with friends use Render.
