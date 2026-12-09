"use client";

import { useEffect, useState } from "react";
import styles from "./card-stack.module.css";

interface HomePreview {
  src: string;
  alt: string;
  title: string;
  meta: string;
}

// Stock property photos (Unsplash) — placeholders until real listings exist.
const HOMES: HomePreview[] = [
  {
    src: "https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=900&q=80",
    alt: "Modern family house with a garden",
    title: "Family home · East Legon",
    meta: "3 bed · GH₵2,400 / month",
  },
  {
    src: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80",
    alt: "Contemporary apartment exterior",
    title: "Modern apartment · Kumasi",
    meta: "2 bed · GH₵1,050 / month",
  },
  {
    src: "https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=900&q=80",
    alt: "Townhouse with a front lawn",
    title: "Townhouse · Tema",
    meta: "4 bed · GH₵3,200 / month",
  },
];

const ROTATE_MS = 4000;

export function CardStack() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) return;

    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HOMES.length);
    }, ROTATE_MS);

    return () => window.clearInterval(timer);
  }, []);

  const active = HOMES[index];

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <div className={styles.image}>
          {HOMES.map((home, i) => (
            <img
              key={home.src}
              src={home.src}
              alt={home.alt}
              aria-hidden={i !== index}
              className={`${styles.photo} ${i === index ? styles.active : ""}`}
            />
          ))}
        </div>
        <div className={styles.caption}>
          <p className={styles.captionTitle}>{active.title}</p>
          <p className={styles.captionMeta}>{active.meta}</p>
        </div>
      </div>
    </div>
  );
}
