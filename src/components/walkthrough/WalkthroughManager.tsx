import { useEffect, useState } from 'react';
import { useWalkthrough } from '../../context/WalkthroughContext';
import SpotlightOverlay from './SpotlightOverlay';
import WalkthroughTooltip from './WalkthroughTooltip';
import WalkthroughModal from './WalkthroughModal';

export default function WalkthroughManager() {
  const {
    isActive,
    currentTour: _currentTour,
    currentStep,
    currentStepIndex,
    totalSteps,
    progress,
    nextStep,
    prevStep,
    skipTour,
    markFirstVisitComplete,
    reopenWelcome,
  } = useWalkthrough();

  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    // If first visit and they close without starting, mark as handled
    if (progress.isFirstVisit) {
      markFirstVisitComplete();
    }
  };

  // Handle click outside spotlight
  const handleSpotlightClick = () => {
    // Optionally warn or just ignore
    // For now, we'll just continue - user can use skip button
  };

  // Tours are opt-in so a first visit never interrupts a search or deep link.
  useEffect(() => {
    const showTours = () => {
      reopenWelcome();
      setIsModalOpen(true);
    };
    window.addEventListener('pokedex:open-tours', showTours);
    return () => window.removeEventListener('pokedex:open-tours', showTours);
  }, [reopenWelcome]);

  return (
    <>
      {/* Welcome / Tour List Modal */}
      <WalkthroughModal isOpen={isModalOpen} onClose={handleCloseModal} />

      {/* Active Tour Overlay */}
      {isActive && currentStep && (
        <>
          <SpotlightOverlay
            targetSelector={currentStep.target}
            isActive={isActive}
            onClickOutside={handleSpotlightClick}
            padding={12}
            borderRadius={8}
          />
          <WalkthroughTooltip
            step={currentStep}
            stepIndex={currentStepIndex}
            totalSteps={totalSteps}
            onNext={nextStep}
            onPrev={prevStep}
            onSkip={skipTour}
          />
        </>
      )}
    </>
  );
}

// Export helper for badge
export function openWalkthroughModal() {
  window.dispatchEvent(new Event('pokedex:open-tours'));
}
