import React, { useId, useState } from 'react';

interface DetailSectionProps {
  title: string;
  children: React.ReactNode;
  theme: string;
  defaultOpen?: boolean;
}

const DetailSection: React.FC<DetailSectionProps> = ({
  title,
  children,
  theme,
  defaultOpen = true,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div>
      <h3 className="text-lg sm:text-xl font-bold text-[var(--guide-accent)]">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full min-h-11 flex items-center justify-between text-left"
          aria-expanded={isOpen}
          aria-controls={panelId}
        >
          {title}
          <svg
            aria-hidden="true"
            className={`w-4 h-4 transition-transform flex-shrink-0 ml-2 ${
              isOpen ? 'rotate-180' : ''
            } ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </h3>
      <div
        className={`border-b-2 mb-3 ${theme === 'dark' ? 'border-primary-300/20' : 'border-primary-600/20'}`}
      />
      <div id={panelId} hidden={!isOpen}>
        {children}
      </div>
    </div>
  );
};

export default DetailSection;
