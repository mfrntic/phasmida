import Link from 'next/link';
import page from '../page.module.css';
import s from './AudienceSection.module.css';

const cards = [
  {
    tag: 'New to terraristics',
    image: '/assets/images/phasmida001_night.jpg',
    title: 'Start confident. Stay informed.',
    description:
      "You don't need to be an expert to give your animal the right environment. Smart Cloud tells you what's actually happening \u2014 in plain language.",
    href: '/smartcloud',
  },
  {
    tag: 'Education & classroom',
    image: '/assets/images/phasmida002_terrarium_diy.jpg',
    title: 'A living science lesson.',
    description:
      'Smart Cloud turns the terrarium into an active data source. Students observe cause and effect in real time \u2014 no extra sensors or lab equipment required.',
    href: '/smartcloud',
  },
  {
    tag: 'Multi-terrarium setups',
    image: '/assets/images/screen_bio_001.jpg',
    title: 'Full visibility across every enclosure.',
    description:
      'Manage multiple terrariums from a single Smart Cloud workspace. Spot deviations before they become problems.',
    href: '/smartcloud',
  },
];

export default function AudienceSection() {
  return (
    <section className={`${page.section} ${page.developersSection}`} id="who-it-is-for">
      <div className={page.container}>
        <p className={page.sectionLabel}>Who it&apos;s for</p>
        <h2 className={page.sectionTitle}>A cloud for everyone who loves the hobby.</h2>
        <div className={s.grid}>
          {cards.map((card) => (
            <article className={s.card} key={card.tag}>
              <div className={s.imageWrapper}>
                <div className={s.image} style={{ backgroundImage: `url(${card.image})` }} />
                <span className={s.tag}>{card.tag}</span>
              </div>
              <div className={s.body}>
                <h3 className={s.title}>{card.title}</h3>
                <p className={s.description}>{card.description}</p>
                {/* <Link className={s.learnMore} href={card.href}>
                  Learn more &rarr;
                </Link> */}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
