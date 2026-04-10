"""RAG quality test: 20 curated questions across 3 categories with confidence scoring."""
import json, urllib.request, ssl, time, os

API_URL = os.environ.get("RAG_WEBHOOK_URL", "https://your-n8n.example.com/webhook/rag-search")
ctx = ssl.create_default_context()

questions = [
    # Technical Questions
    ("Technical", "How do I configure the reporter to work with Playwright in a GitHub Actions pipeline?"),
    ("Technical", "How can I import my existing test cases from a CSV file?"),
    ("Technical", "How do I report parallel test executions from multiple CI jobs into a single test run?"),
    ("Technical", "How can I set up SSO with Microsoft Entra ID (Azure AD) for our company account?"),
    ("Technical", "How do I configure S3 artifact storage so that screenshots and trace files get uploaded?"),
    ("Technical", "How can I use labels and custom fields to filter test cases using TQL queries?"),
    ("Technical", "How do I connect to our Jira project so that failed tests automatically create Jira issues?"),
    ("Technical", "How can I set up the reporter in our GitLab CI pipeline?"),
    # Bug Reports
    ("Bug", "Our Playwright artifacts like video and trace files are not being uploaded. The failure evidence section is always empty."),
    ("Bug", "When I import tests via CSV, existing test cases get overwritten instead of being updated."),
    ("Bug", "The flakiness detection doesn't work correctly -- tests that fail on first run but pass on retry are not marked as flaky."),
    ("Bug", "The Jira integration breaks when the associated test run is deleted."),
    ("Bug", "New label values set via environment variable in CI are not showing up in the filter dropdown."),
    ("Bug", "Test run duration shows incorrect values when reporting from parallel CI jobs."),
    # Feature Requests
    ("Feature", "Is there a way to enforce SSO (Okta) as the only login mechanism and disable email/password login?"),
    ("Feature", "Can the platform integrate with CircleCI?"),
    ("Feature", "Is there a way to restrict what normal users can see in the analytics section?"),
    ("Feature", "Can I create a mixed test plan that includes both automated and manual tests?"),
    ("Feature", "Is there a way to bulk-update Jira integrations across multiple projects?"),
    ("Feature", "Can the platform support importing tests in Xray format from CSV?"),
]

results = []

for i, (cat, q) in enumerate(questions):
    body = json.dumps({"query": q}).encode("utf-8")
    req = urllib.request.Request(API_URL, data=body, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
            data = json.loads(resp.read())
        docs = data.get("docs", [])
        issues = data.get("issues", [])

        doc_summary = []
        for d in docs[:3]:
            score = d.get("rankingScore", 0)
            url = d.get("url", "")
            heading = d.get("heading", "")
            content_preview = (d.get("content", "") or "")[:120]
            source = d.get("source", "")
            doc_summary.append(f"  [{score:.2f}] {heading or url} ({source})\n    {content_preview}...")

        has_good_docs = any(d.get("rankingScore", 0) >= 0.50 for d in docs)
        confidence = "HIGH" if has_good_docs and docs[0].get("content") else "MEDIUM" if docs else "LOW"

        results.append({
            "num": i+1, "cat": cat, "question": q,
            "docs_count": len(docs), "issues_count": len(issues),
            "confidence": confidence,
            "doc_details": "\n".join(doc_summary) if doc_summary else "  (no relevant docs found)"
        })
    except Exception as e:
        results.append({
            "num": i+1, "cat": cat, "question": q,
            "docs_count": 0, "issues_count": 0,
            "confidence": "ERROR",
            "doc_details": f"  Error: {e}"
        })

    time.sleep(0.5)
    print(f"  [{i+1}/20] {cat}: {results[-1]['confidence']} - {q[:60]}...")

# Print summary
high = sum(1 for r in results if r["confidence"] == "HIGH")
medium = sum(1 for r in results if r["confidence"] == "MEDIUM")
low = sum(1 for r in results if r["confidence"] == "LOW")

print(f"\n=== RAG Quality Summary ===")
print(f"HIGH:   {high}/20 ({high*100//20}%)")
print(f"MEDIUM: {medium}/20 ({medium*100//20}%)")
print(f"LOW:    {low}/20 ({low*100//20}%)")
