import { Link } from 'react-router-dom';

function HelpPage() {
  return (
    <div className="page-container narrow">
      <div className="page-header">
        <div>
          <h1 className="page-title">Help &amp; Workspace Guide</h1>
          <p className="page-subtitle">
            Overview of LexiMind tools, guest sessions, and data handling.
          </p>
        </div>
      </div>

      <div className="doc-prose">
        <h2>Getting Started</h2>
        <p>
          LexiMind opens directly into the legal research and document workspace. You can ask
          questions, attach contracts or notes, and switch between tools in the left sidebar
          without creating an account.
        </p>

        <h2>Workspace Tools</h2>
        <ul>
          <li>
            <strong>Legal Assistant:</strong> Conversational legal research with document
            attachments, voice dictation, and multi-language responses.
          </li>
          <li>
            <strong>Documents:</strong> Structured executive summaries, clause-level legal
            analysis, action-item extraction, and follow-up document Q&amp;A.
          </li>
          <li>
            <strong>Transcription:</strong> Upload recorded audio (MP3, WAV, M4A, WEBM, OGG, FLAC)
            or dictate live from your microphone using Whisper transcription.
          </li>
          <li>
            <strong>Translation:</strong> Side-by-side translation for legal correspondence and
            notices while preserving defined terminology.
          </li>
          <li>
            <strong>Reports:</strong> Searchable ledger of saved analyses, transcripts, and
            translations with plain-text export.
          </li>
        </ul>

        <h2>Guest Sessions &amp; Usage Limits</h2>
        <p>
          Unauthenticated visitors receive a 24-hour guest session with a server-enforced limit of
          20 chat messages. When you{' '}
          <Link to="/login">sign in or create an account</Link>, your active guest conversations
          are migrated to your account and private profile settings become available.
        </p>

        <h2>Support</h2>
        <p>
          For assistance or feedback, contact <a href="mailto:support@laximind.ai">support@laximind.ai</a>.
        </p>
      </div>
    </div>
  );
}

export default HelpPage;
