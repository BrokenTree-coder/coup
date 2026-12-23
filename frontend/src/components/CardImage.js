"use client";

import Image from 'next/image';
import { getCardImage } from '@/config/cards';

export default function CardImage({ cardName, className, width = 96, height = 134 }) {
  return (
    <Image
      src={getCardImage(cardName)}
      alt={cardName}
      width={width}
      height={height}
      className={className}
    />
  );
}
