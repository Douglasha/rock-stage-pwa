import React from 'react';

interface BrandLogoProps {
  variant?: 'full' | 'icon';
  className?: string;
}

/**
 * Renderiza automaticamente a versão adaptada ao tema escuro OLED
 * ou ao tema claro via CSS (zero flicker ao alternar tema).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'full',
  className = 'h-10 w-auto object-contain select-none'
}) => {
  const darkSrc = variant === 'icon' ? '/icon-d-dark.png' : '/logo-dark.png';
  const lightSrc = variant === 'icon' ? '/icon-d-light.png' : '/logo-light.png';

  return (
    <>
      <img src={darkSrc} alt="Delta Brothers" className={`brand-logo-dark ${className}`} />
      <img src={lightSrc} alt="Delta Brothers" className={`brand-logo-light ${className}`} />
    </>
  );
};
