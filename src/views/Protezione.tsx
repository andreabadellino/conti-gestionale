// Protezione dagli errori imprevisti: invece della finestra bianca (programma «bloccato»)
// mostra cosa è successo e permette di chiudere la finestra o ricaricare, senza perdere i dati salvati.
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Dove è successo, per il messaggio (es. «il modulo»). */
  dove?: string;
  /** Pulsante per uscire dalla parte che ha avuto l'errore (es. chiudere il modulo). */
  onChiudi?: () => void;
}

export class Protezione extends Component<Props, { errore: Error | null }> {
  state = { errore: null as Error | null };

  static getDerivedStateFromError(errore: Error) {
    return { errore };
  }

  componentDidCatch(errore: Error, info: ErrorInfo) {
    console.error('Errore imprevisto', errore, info.componentStack);
  }

  render() {
    const { errore } = this.state;
    if (!errore) return this.props.children;
    const chiudi = this.props.onChiudi;
    return (
      <div className="overlay">
        <div className="modal" role="alertdialog" aria-modal="true" aria-label="Errore imprevisto" style={{ maxWidth: 520 }}>
          <div className="modal-head"><h3>Si è verificato un errore</h3></div>
          <div className="modal-body">
            <span>Qualcosa non ha funzionato{this.props.dove ? ` nel ${this.props.dove}` : ""}. I dati già salvati non sono stati toccati.</span>
            <span className="note" style={{ fontFamily: 'var(--mono, monospace)' }}>{errore.message}</span>
          </div>
          <div className="modal-foot">
            {chiudi && (
              <button className="btn btn-secondary" onClick={() => { this.setState({ errore: null }); chiudi(); }}>Chiudi</button>
            )}
            <button className="btn btn-primary" onClick={() => (chiudi ? this.setState({ errore: null }) : window.location.reload())}>
              {chiudi ? 'Riprova' : 'Ricarica il programma'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
