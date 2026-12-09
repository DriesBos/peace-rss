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
    lead: 'A calm reader for the blogs, newsletters, podcasts and channels you chose. No algorithm, just light through the leaves.',
    cta: 'Start reading',
  },
  closing: {
    title: 'Enjoy reading in light.',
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
      title: 'No algorithm. Just the dots you pick.',
      text: 'Follow blogs, websites, podcasts and YouTube, not just RSS. Switch sources on and off. The list only ever shows what you chose, newest first.',
    },
    formats: {
      title: 'Build the feed that inspires you.',
      text: 'Create attention for blogs, websites, newsletters, podcasts and videos that give you focus and energy.',
      pickerLabel: 'Show the page for',
    },
    agent: {
      title: 'Curate by hand or let your agent do the work.',
      text: 'Add journalists you admire, or give your agent a list of favorites.',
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
    lead: 'Komorebi is free, without ads, made by one person. If it brings you calm, you can make a one-time donation.',
    pageLead:
      'Komorebi has no ads, no tracking cookies and no subscription. It is made by one person and runs on a small server in Frankfurt. If it gives you calmer reading, a one-time donation helps keep it that way.',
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
      tags: 'Tags',
      prompts: {
        favorites: 'Add the feeds from my favorite websites',
        sortTags: 'Show my most used tags first',
        travel: 'Tag everything about Japan as Travel.',
        writers: 'Follow these three journalists and group them under Writers.',
        rename: 'Rename Reading to Next reads, and A friend’s blog to Sarah’s journey.',
      },
    },
    read: {
      title: 'Five Studies on Light',
      source: 'Hana Mori',
      caption: 'From the series Shadows, autumn',
      paragraphs: [
        'In the gap between two leaves the sun draws itself on the pavement, a small round coin of light. Every gap does it, so under a tree in summer the ground is covered in suns, each one a picture of the sky.',
        'The Japanese have a word for it: komorebi, light filtering through leaves. It moves when the wind moves, and it never repeats. These five studies follow it through one day, from the first light on a white wall to the long gold of the evening.',
        'The first study is the quietest. A window, a curtain, and the shadow of a tree that grows outside.',
      ],
    },
    listen: {
      title: '41. The long middle',
      source: 'A design podcast',
      episode: 'The long middle',
      paragraphs: [
        'Most projects start with energy and end with relief. It’s the middle that nobody talks about, the long stretch where the idea is no longer new and not yet finished.',
        'I think that’s where the good work happens, actually. You stop performing and start looking. You notice the small things that are wrong.',
        'So how do you stay in it? For me it’s a walk in the morning, before the screen. Forty minutes, the same route, no podcast in my ears.',
        'Is that where the ideas come from? Not really. It’s more that I come back emptier, and there’s room again for the thing I was making.',
        'The other part is keeping the work visible. Pinned up on the wall, printed, so I walk past it while I make coffee and catch it off guard.',
        'I like that: catching your own work off guard. You see it for a second the way someone else would, before you start defending it.',
        'And then there’s the boring part. Showing up at nine, doing the small tasks, fixing the margins. The middle is mostly that, and that’s fine.',
        'We had a project last spring that stayed in the middle for months. Nothing was wrong with it, it just wasn’t finished. It needed time more than ideas.',
        'How did you know it was done? It got quiet. The list of things that bothered me got shorter, and one morning there was nothing left on it.',
        'That’s a good place to stop, I think. Thank you for coming in, and for the coffee. Next week: why we still sketch on paper.',
      ],
    },
    watch: {
      title: 'First snow at the Golden Pavilion',
      source: 'A YouTube documentary',
      paragraphs: [
        'Seven quiet minutes at Kinkaku-ji on the morning of the first snow. No music, no voice, just the pond, the pavilion and the snow coming down.',
        'Filmed in one take from the far side of the water. The camera never moves; only the snow does, and now and then a crow crosses the frame.',
        'The temple gets a few snowy mornings a year, and the gardeners say the crowds arrive within the hour. The film begins before they do, in the blue light just after the gates open.',
        'What it finds is a kind of stillness that is hard to film. Nothing happens, and yet you can’t look away: the roofs turn white, the reflection softens, the pond goes quiet.',
        'Watch it with the sound off, or better, with a window open. It works the way a fire does, or the sea.',
      ],
    },
  },
} as const;
