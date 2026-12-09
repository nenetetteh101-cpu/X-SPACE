import type { HomeListing } from "@/lib/data/homes";
import styles from "./home-card.module.css";

export function HomeCard({ home }: { home: HomeListing }) {
  return (
    <article className={styles.card}>
      <div className={styles.cardImage}>
        <img src={home.image} alt={home.alt} loading="lazy" />
        <span className={styles.price}>{home.price}</span>
      </div>
      <p className={styles.category}>
        {home.category} · {home.location}
      </p>
      <h2 className={styles.heading}>{home.title}</h2>
      <p className={styles.author}>
        By <span className={styles.name}>{home.landlord}</span> · {home.listed}
      </p>
    </article>
  );
}
