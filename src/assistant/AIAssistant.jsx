import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquare, Plus, Send, Sparkles } from 'lucide-react';

import AnswerScopeControls, { useAnswerScope } from './AnswerScope';
import ChatMessage from './ChatMessage';

import './assistant.css';

const SUGGESTED_QUESTIONS = {
  documents: [
    'How is this project structured?',
    'What technologies does this project use?'
  ],
  interview: [
    'What is dependency injection?',
    'How should I answer a question about handling a disagreement?'
  ]
};

export default function AIAssistant() {
  const scope = useAnswerScope();
  const { mode, projectId, selectedProject, canAsk, loadingProjects, projectError } = scope;
  const scopeKey = `${mode}:${projectId}`;

  const [history, setHistory] = useState([]);
  const [question, setQuestion] = useState('');
  const [answerStyle, setAnswerStyle] = useState('natural');
  const [pendingScope, setPendingScope] = useState('');
  const [failure, setFailure] = useState(null);
  const sending = Boolean(pendingScope);
  const error = failure?.scopeKey === scopeKey ? failure.message : '';

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const messages = useMemo(
    () => history.filter((message) => message.scopeKey === scopeKey),
    [history, scopeKey]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, pendingScope]);

  const sendQuestion = async () => {
    const text = question.trim();
    if (!text || sending || !canAsk) return;

    const userMessage = { id: crypto.randomUUID(), role: 'user', content: text, scopeKey };
    setQuestion('');
    setFailure(null);
    setHistory((current) => [...current, userMessage]);
    setPendingScope(scopeKey);

    try {
      if (!window.echoDesktop?.askKnowledgeQuestion) {
        throw new Error('Echo desktop bridge is unavailable. Restart the application.');
      }
      const conversation = messages
        .slice(-8)
        .map(({ role, content }) => `${role === 'user' ? 'User' : 'Assistant'}: ${content}`)
        .join('\n');
      const result = await window.echoDesktop.askKnowledgeQuestion({
        mode,
        question: text,
        projectId: projectId || null,
        conversation,
        answerStyle
      });
      const assistantMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: result?.answer || 'No answer was returned.',
        provider: result?.provider,
        model: result?.model,
        sources: result?.sources || [],
        retrieval: result?.retrieval || null,
        scopeKey
      };
      setHistory((current) => [...current, assistantMessage]);
    } catch (requestError) {
      setFailure({ scopeKey, message: requestError?.message || 'Could not generate an answer.' });
      setQuestion(text);
      setHistory((current) => current.filter((message) => message.id !== userMessage.id));
    } finally {
      setPendingScope('');
      inputRef.current?.focus();
    }
  };

  const startNewConversation = () => {
    setHistory((current) => current.filter((message) => message.scopeKey !== scopeKey));
    setQuestion('');
    setFailure(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      sendQuestion();
    }
  };

  const scopeDescription = selectedProject
    ? `Project context: ${selectedProject.name}`
    : mode === 'interview' && !projectId
      ? 'Interview practice without project documents'
      : projectError || (loadingProjects ? 'Loading projects…' : 'Select a project to continue');

  return (
    <section className="assistant-page">
      <header className="assistant-page-header">
        <h1>AI Assistant</h1>
        <button
          type="button"
          className="assistant-new-chat-button"
          onClick={startNewConversation}
          disabled={sending}
        >
          <Plus size={15} />
          New conversation
        </button>
      </header>

      <div className="assistant-toolbar">
        <AnswerScopeControls scope={scope} disabled={sending} />
        <label className="assistant-style-control">
          <span>Answer style</span>
          <select value={answerStyle} onChange={(event) => setAnswerStyle(event.target.value)}>
            <option value="natural">Natural</option>
            <option value="concise">Concise</option>
            <option value="technical">Technical</option>
            <option value="detailed">Detailed</option>
          </select>
        </label>
      </div>

      <div className="assistant-chat-panel">
        <div className="assistant-chat-scroll">
          {messages.length === 0 ? (
            <div className="assistant-welcome">
              <div className="assistant-welcome-icon"><Sparkles size={23} /></div>
              <h2>{mode === 'interview' ? 'Practice an interview answer' : 'Ask your project documents'}</h2>
              <p>
                {mode === 'interview'
                  ? 'Choose a project for questions about your work. Share a real example when practicing a personal answer.'
                  : 'Choose a project to search its indexed documents. Import files in Knowledge Library if you need more sources.'}
              </p>
              {canAsk && (
                <div className="assistant-suggestions">
                  {SUGGESTED_QUESTIONS[mode].map((item) => (
                    <button
                      key={item}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setQuestion(item);
                        inputRef.current?.focus();
                      }}
                    >
                      <MessageSquare size={13} />
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="assistant-messages">
              {messages.map((message) => <ChatMessage key={message.id} message={message} />)}
              {pendingScope === scopeKey && (
                <div className="assistant-thinking" role="status">
                  <Loader2 size={16} className="assistant-spin" />
                  <span>{projectId ? 'Searching project documents…' : 'Preparing an interview answer…'}</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <form className="assistant-composer" onSubmit={(event) => {
          event.preventDefault();
          sendQuestion();
        }}>
          {error && <div className="assistant-error" role="alert">{error}</div>}
          <textarea
            ref={inputRef}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={mode === 'interview' ? 'Enter an interview question…' : 'Ask about the selected project…'}
            aria-label="Question"
            rows={2}
            disabled={sending}
          />
          <div className="assistant-composer-footer">
            <span>{scopeDescription}</span>
            <button
              type="submit"
              className="assistant-send-button"
              disabled={!question.trim() || sending || !canAsk}
              aria-label="Send question"
            >
              {sending ? <Loader2 size={15} className="assistant-spin" /> : (
                <>
                  <span>Ask Echo</span>
                  <Send size={14} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
