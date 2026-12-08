function PrivacyPage() {
  return (
    <div className="page-container narrow">
      <div className="page-header">
        <div>
          <h1 className="page-title">Privacy Policy</h1>
          <p className="page-subtitle">Last updated: December 2026</p>
        </div>
      </div>

      <div className="doc-prose">
        <h2>1. Overview</h2>
        <p>
          LexiMind respects your privacy and handles personal and workspace data in accordance with
          this policy.
        </p>

        <h2>2. Information Processed</h2>
        <ul>
          <li>
            <strong>Account information:</strong> When you register or sign in, we store your name,
            email address, hashed password, and optional profile photo.
          </li>
          <li>
            <strong>Workspace content:</strong> Conversations, uploaded documents, and transcripts
            processed through the server are stored to support session continuity.
          </li>
          <li>
            <strong>Browser-local preferences:</strong> Saved reports, model preferences, and
            optional user-provided API keys are stored locally in your browser.
          </li>
        </ul>

        <h2>3. Retention</h2>
        <p>
          Guest session cookies and unauthenticated session records expire after 24 hours unless
          migrated into a registered account.
        </p>

        <h2>4. Security &amp; Your Rights</h2>
        <p>
          We use HTTP-only session cookies for guest tracking, hashed credentials for user
          accounts, and standard transport protections. You may request access to, correction of, or
          deletion of your account data at any time.
        </p>

        <h2>5. Contact</h2>
        <p>
          Privacy inquiries may be sent to{' '}
          <a href="mailto:privacy@laximind.ai">privacy@laximind.ai</a>.
        </p>
      </div>
    </div>
  );
}

export default PrivacyPage;
