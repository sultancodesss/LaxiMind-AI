import { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  FileAudio,
  Mic,
  MicOff,
  Copy,
  Check,
  Bookmark,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import MarkdownContent from '../Components/MarkdownContent';
import {
  API_URL,
  getAuthHeaders,
  getPreferences,
  saveReportToLocal,
} from '../utils/api';

function formatDuration(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function TranscriptionPage() {
  const [tab, setTab] = useState('upload');

  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [actionType, setActionType] = useState('transcribe');
  const fileInputRef = useRef(null);

  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [livePreview, setLivePreview] = useState('');
  const [speechSupported] = useState(
    () => !!(window.SpeechRecognition || window.webkitSpeechRecognition)
  );

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const timerRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultText, setResultText] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => setDuration((p) => p + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
    };
  }, []);

  const validateAndSetFile = (selectedFile) => {
    if (!selectedFile) return;
    setError('');
    setResultText('');
    setSaved(false);

    const maxBytes = 25 * 1024 * 1024;
    if (selectedFile.size > maxBytes) {
      setError('File exceeds the 25 MB audio limit.');
      return;
    }

    const ext = (selectedFile.name.split('.').pop() || '').toLowerCase();
    const validExts = ['mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm', 'ogg', 'flac'];
    if (!validExts.includes(ext) && !selectedFile.type.startsWith('audio/')) {
      setError('Unsupported format. Upload MP3, WAV, M4A, WEBM, OGG, or FLAC.');
      return;
    }

    setFile(selectedFile);
  };

  const transcribeAudioBlob = async (audioFile, mode = 'transcriptions') => {
    const formData = new FormData();
    formData.append('file', audioFile);
    formData.append('mode', mode);

    const res = await fetch(`${API_URL}/api/audio/transcribe`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: formData,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Audio transcription failed (${res.status}).`);
    }
    return data.text || '';
  };

  const handleProcessFile = async () => {
    if (!file) return;

    setLoading(true);
    setError('');
    setResultText('');
    setSaved(false);

    try {
      const mode = actionType === 'translate' ? 'translations' : 'transcriptions';
      const transcript = await transcribeAudioBlob(file, mode);

      if (actionType === 'summarize') {
        const prefs = getPreferences();
        const res = await fetch(`${API_URL}/api/legal/summarize`, {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            content: transcript,
            model: prefs.model,
          }),
        });
        const data = await res.json().catch(() => ({}));
        setResultText(res.ok ? data.summary || transcript : transcript);
      } else {
        setResultText(transcript);
      }
    } catch (err) {
      setError(err.message || 'Unable to process audio file.');
    } finally {
      setLoading(false);
    }
  };

  const startRecording = async () => {
    setError('');
    setAudioUrl(null);
    setLiveTranscript('');
    setLivePreview('');
    setResultText('');
    setSaved(false);
    audioChunksRef.current = [];
    setDuration(0);

    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('Audio recording is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) =>
        MediaRecorder.isTypeSupported(t)
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: blobType });
        if (audioChunksRef.current.length > 0) {
          setAudioUrl(URL.createObjectURL(blob));
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);

      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          let interim = '';
          let finalPart = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const t = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) finalPart += t;
            else interim += t;
          }
          setLivePreview(interim.trim());
          if (finalPart) {
            setLiveTranscript((prev) => `${prev} ${finalPart.trim()}`.trim());
          }
        };
        recognitionRef.current = rec;
        try {
          rec.start();
        } catch {
          // Ignore if already started
        }
      }
    } catch (err) {
      setError(err.message || 'Microphone access denied.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsRecording(false);
  };

  const refineRecording = async (mode = 'transcriptions') => {
    if (audioChunksRef.current.length === 0) return;

    setLoading(true);
    setError('');
    setSaved(false);

    try {
      const blobType = mediaRecorderRef.current?.mimeType || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: blobType });
      const ext = blobType.includes('mp4') ? 'mp4' : blobType.includes('ogg') ? 'ogg' : 'webm';
      const recordingFile = new File([blob], `dictation.${ext}`, {
        type: blobType.split(';')[0],
      });

      const text = await transcribeAudioBlob(recordingFile, mode);
      setResultText(text);
    } catch (err) {
      setError(err.message || 'Failed to transcribe recording.');
    } finally {
      setLoading(false);
    }
  };

  const displayOutput = resultText || (tab === 'live' ? liveTranscript || livePreview : '');

  const handleCopy = () => {
    if (!displayOutput) return;
    navigator.clipboard.writeText(displayOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = () => {
    if (!displayOutput) return;
    saveReportToLocal({
      type: tab === 'live' ? 'live' : actionType,
      title:
        tab === 'live'
          ? `Voice Dictation (${formatDuration(duration)})`
          : `Transcription: ${file?.name || 'Audio'}`,
      originalText:
        tab === 'live'
          ? `Live recording (${formatDuration(duration)})`
          : `Audio file: ${file?.name || 'Recording'}`,
      resultText: displayOutput,
      ...(tab === 'live'
        ? { duration: formatDuration(duration) }
        : file
        ? { fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB` }
        : {}),
    });
    setSaved(true);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Transcription</h1>
          <p className="page-subtitle">
            Convert recorded hearings, client memos, or live voice dictation into clean text.
          </p>
        </div>

        <div className="tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upload'}
            className={`tab-btn ${tab === 'upload' ? 'active' : ''}`}
            onClick={() => setTab('upload')}
          >
            Audio File
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'live'}
            className={`tab-btn ${tab === 'live' ? 'active' : ''}`}
            onClick={() => setTab('live')}
          >
            Live Dictation
          </button>
        </div>
      </div>

      <div className="workbench-grid">
        <div className="workbench-pane">
          {tab === 'upload' ? (
            <>
              <div
                className={`dropzone-flat ${dragActive ? 'active' : ''}`}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files?.[0]) validateAndSetFile(e.dataTransfer.files[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mp3,.wav,.m4a,.webm,.mp4,.ogg,.flac"
                  onChange={(e) => validateAndSetFile(e.target.files?.[0])}
                  style={{ display: 'none' }}
                />
                <UploadCloud size={22} style={{ color: '#737773', marginBottom: 6 }} />
                <div style={{ fontWeight: 500, fontSize: 13.5 }}>
                  Drop an audio file here or click to browse
                </div>
                <div style={{ fontSize: 12, color: '#737773', marginTop: 2 }}>
                  MP3, WAV, M4A, WEBM, OGG, FLAC up to 25 MB
                </div>
              </div>

              {file && (
                <div className="file-selected-row">
                  <div className="flex-row" style={{ minWidth: 0 }}>
                    <FileAudio size={15} style={{ color: '#254D3B', flexShrink: 0 }} />
                    <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {file.name}
                    </span>
                    <span style={{ fontSize: 12, color: '#737773' }}>
                      ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setFile(null);
                      setResultText('');
                    }}
                    aria-label="Remove audio file"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label" htmlFor="audioMode">
                  Processing mode
                </label>
                <select
                  id="audioMode"
                  className="select"
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value)}
                >
                  <option value="transcribe">Verbatim Transcription</option>
                  <option value="translate">Translate Spoken Audio to English</option>
                  <option value="summarize">Transcribe &amp; Executive Summary</option>
                </select>
              </div>

              <button
                type="button"
                className="btn-primary"
                onClick={handleProcessFile}
                disabled={loading || !file}
              >
                {loading && <Loader2 size={15} className="spin" />}
                <span>{loading ? 'Processing audio...' : 'Transcribe audio'}</span>
              </button>
            </>
          ) : (
            <div className="output-surface" style={{ minHeight: 'auto', padding: 18 }}>
              <div
                className="flex-row"
                style={{ justifyContent: 'space-between', marginBottom: 16 }}
              >
                <div className="flex-row">
                  {isRecording && <span className="recording-dot" />}
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: '#737773' }}>
                    {isRecording ? 'RECORDING' : 'READY'}
                  </span>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                  {formatDuration(duration)}
                </span>
              </div>

              {!speechSupported && (
                <div className="notice info" style={{ marginBottom: 14 }}>
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Live browser preview is unavailable here. Recording still captures audio for
                    transcription.
                  </span>
                </div>
              )}

              <div className="flex-row" style={{ marginBottom: audioUrl ? 16 : 0 }}>
                {isRecording ? (
                  <button type="button" className="btn-danger-outline" onClick={stopRecording}>
                    <MicOff size={15} />
                    <span>Stop recording</span>
                  </button>
                ) : (
                  <button type="button" className="btn-primary" onClick={startRecording}>
                    <Mic size={15} />
                    <span>Start dictation</span>
                  </button>
                )}
              </div>

              {audioUrl && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  <audio src={audioUrl} controls style={{ width: '100%', marginBottom: 12 }} />
                  <div className="flex-row flex-wrap">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => refineRecording('transcriptions')}
                      disabled={loading}
                    >
                      {loading && <Loader2 size={14} className="spin" />}
                      <span>Refine transcript</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => refineRecording('translations')}
                      disabled={loading}
                    >
                      Translate to English
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="output-surface">
          <div className="output-surface-header">
            <span className="output-surface-title">Transcript</span>
            {displayOutput && (
              <div className="flex-row">
                <button type="button" className="btn-ghost" onClick={handleCopy}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleSave}
                  disabled={saved}
                >
                  <Bookmark size={13} />
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="output-surface-body">
            {loading ? (
              <div className="message-loading-row">
                <Loader2 size={15} className="spin" />
                <span>Transcribing audio...</span>
              </div>
            ) : error ? (
              <div className="notice error">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>{error}</div>
              </div>
            ) : displayOutput ? (
              <MarkdownContent content={displayOutput} />
            ) : (
              <div className="output-empty">
                Upload an audio recording or start live dictation to generate a transcript.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TranscriptionPage;
