/**
 * Copy for the signed-out side: the sign-in modal (every step) and the
 * feedback form. Every string here is listed on /dev/copy (dev only) for QA.
 * Text with a value in it is a function.
 */
export const landingCopy = {
  signIn: {
    signup: {
      title: 'Start reading',
      swap: 'Already have an account?',
      swapAction: 'Sign in',
    },
    signin: {
      title: 'Welcome back',
      swap: 'New here?',
      swapAction: 'Sign up',
    },
    emailLabel: 'Email',
    emailHint: 'Email, or paste your sign-in link',
    didYouMean: 'Did you mean',
    newsletter: 'Subscribe to newsletter',
    sending: 'Sending…',
    sendLink: 'Send link',

    verifyingTitle: 'Signing you in',
    oneMoment: 'One moment…',

    sentTitle: 'Check your inbox',
    sentTo: 'We sent a sign-in link to ',
    resentTo: 'We sent a new link to ',
    expiresIn: '. It expires in 15 minutes.',
    pasteLabel: 'Sign-in link',
    pastePlaceholder: 'Paste your sign-in link',
    pasteHint: 'Or open the link in the email.',
    notALink: 'That isn’t a sign-in link.',
    resendIn: (seconds: number) => `Resend link in ${seconds}s`,
    resend: 'Resend link',
    differentEmail: 'Use a different email',

    errors: {
      expired: 'That link has expired or was already used. Request a new one.',
      generic: 'Something went wrong. Try again.',
      enterEmail: 'Enter your email address.',
      badEmail: 'That doesn’t look like an email address.',
    },
  },

  feedback: {
    intro: 'Komorebi is a work in progress, so your feedback helps a lot. Be as detailed as you can.',
    emailLabel: 'Your email',
    messageLabel: 'Message',
    messagePlaceholder: 'An idea, a bug, a feed that won’t load…',
    sending: 'Sending…',
    send: 'Send feedback',
    sent: 'Message sent.',
    closesIn: (seconds: number) => `This closes in ${seconds}s`,
    errors: {
      enterEmail: 'Enter your email address.',
      badEmail: 'That doesn’t look like an email address.',
      writeMessage: 'Write your message.',
      writeMore: 'Message is too short.',
      tooLong: (max: number) => `Keep it under ${max} characters.`,
      notSent: 'Your message didn’t send. Try again in a moment.',
      offline: 'Your message didn’t send. Check your connection and try again.',
    },
  },

  /** Site name and description in the browser tab and share cards. */
  meta: {
    title: 'Komorebi Reader',
    description: 'Enjoy your reading',
    /** The home page's own title and description (search results, shared links). */
    homeTitle: 'Komorebi Reader — a calm reader for the feeds you choose',
    homeDescription:
      'A calm reader for the blogs, newsletters, podcasts and channels you chose. No algorithm, just light through the leaves.',
  },

  /** The landing page (signed out). */
  hero: {
    title: 'Komorebi',
    lead: 'A joyful reader that brings the blogs, newsletters, podcasts and channels you curate into a comfy nook, free of ads and trackers.',
    cta: 'Start reading',
  },
  closing: {
    title: 'Enjoy your reading.',
    cta: 'Start reading',
  },
  /** The not-found page (any unknown URL), signed in or out. */
  notFound: {
    metaTitle: 'Page not found · Komorebi Reader',
    title: '404',
    lead: 'This page doesn’t exist. It may have moved, or the link is wrong.',
    home: 'Go home',
    back: 'Back to reading',
    signIn: 'Sign in',
  },
  authDock: {
    signIn: 'Sign in',
    signUp: 'Sign up',
  },
  features: {
    sources: {
      title: 'No algorithm. Just the feed you build.',
      text: 'Follow blogs, websites, podcasts and YouTube, not just RSS. Switch sources on and off.',
    },
    formats: {
      title: 'A comfy nook to read in.',
      text: 'Ditch ads and trackers for a private space that gives energy, and builds focus.',
      pickerLabel: 'Show the page for',
    },
    agent: {
      title: 'Curate by hand or let your agent do the work.',
      text: 'Add people you want to follow, or give your agent a list of favorites.',
    },
  },
  footer: {
    name: 'Komorebi Reader',
    madeBy: 'Made by',
    maker: 'Dries Bos',
    navLabel: 'More',
    about: 'About',
    feedback: 'Feedback',
    terms: 'Terms',
    privacy: 'Privacy',
  },
  modal: {
    close: 'Close',
    feedbackTitle: 'Feedback',
    feedbackSent: 'Thanks!',
  },
  /** Donate link, modal and /support page. Payment copy says donation (Dries's decision, Dec 8). */
  tip: {
    link: 'Donate',
    title: 'Donate',
    lead: 'Komorebi is a work in progress that is built by one person. It’s free and ad-free. If you enjoy reading here, support it with a donation.',
    pageLead:
      'Komorebi is a work in progress that is built by one person. It’s free and ad-free. If you enjoy reading here, support it with a donation.',
  },
  backToHome: 'Back to home',
  lastUpdated: (date: string) => `Last updated ${date}`,

  /** Text inside the phone mockups on the landing page. */
  demo: {
    from: 'From',
    feedEmpty: 'Nothing here yet.',
    feedEmptyHint: 'Switch a source on.',
    agent: {
      ask: 'Ask your agent',
      prompts: {
        favorites: 'Add the feeds from my favorite websites',
        travel: 'Tag everything about Japan as Travel.',
        writers: 'Follow these three journalists and group them under Writers.',
        rename: 'Rename Reading to Next reads.',
      },
    },
    read: {
      title: 'Learning to read again',
      source: 'Ines Vale',
      caption: 'Art Ringger, Book Forest to Data Network, 1995',
      paragraphs: [
        'Every app on your phone is competing for the same few seconds of you. Tristan Harris, once a design ethicist at Google, calls it a race to the bottom of the brain stem: whoever pulls hardest at our impulses wins.',
        'It shows. The psychologist Gloria Mark found that in 2004 we kept our attention on one screen for about two and a half minutes. Today it is 47 seconds, and after an interruption it can take almost half an hour to fully settle back in.',
        'Maryanne Wolf, who studies the reading brain, noticed the skimming had crept into her books too. Her good news: deep reading comes back with practice. One page, no notifications, a little slower than feels natural.',
      ],
    },
    listen: {
      title: 'A return to focus',
      source: 'Design podcast',
      episode: 'A return to focus',
      paragraphs: [
        'So you started tracking how long people look at one screen before they switch. What did you find?',
        'Twenty years ago it was about two and a half minutes. Now it’s under a minute. And the surprising part: half the time nobody interrupts us. We interrupt ourselves.',
        'Why would we do that?',
        'Because every app is designed to be the more interesting option. A feed never ends, so there’s always something newer than the thing you’re doing. It’s not a lack of willpower. The room is built against you.',
        'Then the fix is a digital detox? A week in a cabin, no phone?',
        'I’m not a fan. It works like a crash diet. You come back and fall into the same habits within days. What lasts is changing the room: fewer sources, no red badges, things you chose yourself.',
        'And the time you get back, what do you do with it?',
        'Read one thing all the way through. Go for a walk without a podcast, sorry. Let your mind wander for a bit. Attention is like a battery, and boredom is how it recharges.',
        'How long before it comes back?',
        'Weeks, not days. But it does come back. The first long article feels hard, the third one feels like reading again.',
      ],
    },
    watch: {
      title: 'Where attention rests',
      source: 'YouTube documentary',
      paragraphs: [
        'In 1982 Japan\u2019s Forestry Agency gave a name to something people already knew: shinrin-yoku, forest bathing. No hike, no goal. You walk slowly, look, listen and breathe.',
        'Researchers then measured it. In studies across 24 forests, people who spent time among trees had lower stress hormones, a calmer pulse and lower blood pressure than the same people walking in a city. Qing Li found the body\u2019s defences still raised a week after a short forest stay.',
        'The trick is that nature asks for nothing. Leaves, snow and water hold your eyes softly, so your attention can rest instead of being pulled.',
        'Watch it with the sound off, or better, go outside.',
      ],
    },
  },
} as const;
