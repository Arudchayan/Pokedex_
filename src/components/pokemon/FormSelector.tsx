import React from 'react';
import { PokemonForm } from '../../types';

interface FormSelectorProps {
  forms: PokemonForm[];
  selectedForm: PokemonForm;
  onSelectForm: (form: PokemonForm) => void;
  isShiny: boolean;
}

const FormSelector: React.FC<FormSelectorProps> = ({
  forms,
  selectedForm,
  onSelectForm,
  isShiny,
}) => {
  return (
    <div className="species-forms">
      {forms.map((form) => (
        <button
          key={form.id}
          onClick={() => onSelectForm(form)}
          type="button"
          aria-label={form.formName}
          aria-pressed={selectedForm.id === form.id}
        >
          <img
            src={isShiny ? form.shinyImageUrl : form.imageUrl}
            alt={form.formName}
            className="h-16 w-16 mx-auto object-contain"
          />
          <span className="text-xs font-semibold capitalize mt-1">{form.formName}</span>
        </button>
      ))}
    </div>
  );
};

export default FormSelector;
