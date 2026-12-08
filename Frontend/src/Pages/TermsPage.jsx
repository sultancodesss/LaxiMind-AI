function TermsPage() {
  return (
    <div className="page-container narrow">
      <div className="page-header">
        <div>
          <h1 className="page-title">Terms of Service</h1>
          <p className="page-subtitle">Last updated: December 2026</p>
        </div>
      </div>

      <div className="doc-prose">
        <h2>1. Acceptance of Terms</h2>
        <p>
          By accessing or using the LexiMind workspace, you agree to be bound by these Terms of
          Service.
        </p>

        <h2>2. Legal Information Disclaimer</h2>
        <p>
          LexiMind provides general legal information and document-analysis tools, not
          professional legal advice. Using LexiMind does not create an attorney-client
          relationship. Consult a qualified attorney licensed in your jurisdiction for advice on
          specific legal matters.
        </p>

        <h2>3. Acceptable Use</h2>
        <p>
          You are responsible for the documents, prompts, and audio you submit and must ensure you
          have the right to process such material. Do not attempt to bypass guest usage limits or
          interfere with service availability.
        </p>

        <h2>4. Limitation of Liability</h2>
        <p>
          The workspace is provided on an &ldquo;as is&rdquo; basis without warranties of accuracy,
          completeness, or fitness for a particular legal purpose. Always verify statutory
          citations, deadlines, and contractual obligations independently.
        </p>

        <h2>5. Contact</h2>
        <p>
          Questions about these terms may be directed to{' '}
          <a href="mailto:privacy@laximind.ai">privacy@laximind.ai</a>.
        </p>
      </div>
    </div>
  );
}

export default TermsPage;
