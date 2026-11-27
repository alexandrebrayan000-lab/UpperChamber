import { BookOpenText, Layers, Quote, X } from 'lucide-react';
import type { SermonType } from '../types/sermon';

interface NewSermonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: (type: SermonType) => void;
}

const SERMON_OPTIONS: Array<{
  type: SermonType;
  title: string;
  description: string;
  icon: typeof BookOpenText;
}> = [
  {
    type: 'expositivo',
    title: 'Sermão Expositivo',
    description:
      'Desenvolvido a partir da exposição contínua de uma passagem ou capítulo bíblico, explicando o texto em seu contexto.',
    icon: BookOpenText,
  },
  {
    type: 'tematico',
    title: 'Sermão Temático',
    description:
      'Construído em torno de um tema ou assunto central, reunindo diferentes versículos da Bíblia que tratam do mesmo propósito.',
    icon: Layers,
  },
  {
    type: 'textual',
    title: 'Sermão Textual',
    description:
      'Estruturado diretamente sobre as partes e ideias principais de um único versículo ou texto bíblico curto.',
    icon: Quote,
  },
];

export function NewSermonModal({
  isOpen,
  onClose,
  onSelectType,
}: NewSermonModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-sermon-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="new-sermon-modal-title">Novo sermão</h2>
            <p className="modal-subtitle">
              Escolha a estrutura que deseja seguir para esta pregação
            </p>
          </div>
          <button
            type="button"
            className="icon-action-btn"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sermon-type-grid">
          {SERMON_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.type}
                type="button"
                className="sermon-type-card"
                onClick={() => onSelectType(option.type)}
              >
                <div className="sermon-type-icon">
                  <Icon size={20} />
                </div>
                <div className="sermon-type-content">
                  <h3>{option.title}</h3>
                  <p>{option.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
