import { Reveal } from './components/Reveal';
import { Hero } from './components/Hero';
import { MarketBoard } from './components/MarketBoard';
import { WhyFelix } from './components/WhyFelix';
import { FeaturedMarket } from './components/FeaturedMarket';
import { MarketInsights } from './components/MarketInsights';
import styles from './home.module.css';

export default function HomePage() {
  return (
    <div className={styles.page}>
      <Hero />

      <Reveal>
        <MarketBoard />
      </Reveal>

      <Reveal>
        <WhyFelix />
      </Reveal>

      <Reveal>
        <FeaturedMarket />
      </Reveal>

      <Reveal>
        <MarketInsights />
      </Reveal>
    </div>
  );
}
