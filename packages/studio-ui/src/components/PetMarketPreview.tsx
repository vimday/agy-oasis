import type { StudioPetMarketPillItem } from './pet-card-helpers.js';

interface Props {
  marketPreview: StudioPetMarketPillItem[];
  isZh: boolean;
}

export function PetMarketPreview({ marketPreview, isZh }: Props) {
  if (!marketPreview.length) return null;
  return (
    <div class="oasis-pet-market-pill" data-cn={isZh ? '1' : '0'} data-dir={marketPreview[0]!.dir}>
      <span class="oasis-pet-market-dot" aria-hidden="true" />
      {marketPreview.map((item, idx) => (
        <span key={idx} class="oasis-pet-market-item" data-dir={item.dir}>
          {idx > 0 && <span class="oasis-pet-market-sep">·</span>}
          {item.label && <span class="oasis-pet-market-lbl">{item.label}</span>}
          <span>{item.price}</span>
          {item.delta && <span class="oasis-pet-market-delta">{item.delta}</span>}
        </span>
      ))}
    </div>
  );
}
