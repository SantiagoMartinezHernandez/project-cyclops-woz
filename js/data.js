/**
 * Project Cyclops — Domain Data, Multilingual PB&J Cues & Evaluation Instruments
 * Sources: Controlled Evaluation plan.pdf (VCNL / UCD HS26) + Marco PB&J Task Design
 */
(function (global) {
  'use strict';

  const GEMINI_TTS_MODELS = [
    {
      id: 'gemini-3.8-flash-lite-tts',
      label: 'Gemini 3.8 Flash-Lite TTS (Fastest / Low Latency)'
    },
    {
      id: 'gemini-3.8-flash-tts',
      label: 'Gemini 3.8 Flash TTS (Highest Expressiveness)'
    }
  ];

  const GEMINI_VOICES = [
    { id: 'Kore', label: 'Kore — Firm & Clear' },
    { id: 'Charon', label: 'Charon — Informative' },
    { id: 'Sulafat', label: 'Sulafat — Warm' },
    { id: 'Iapetus', label: 'Iapetus — Clear' },
    { id: 'Schedar', label: 'Schedar — Even & Steady' },
    { id: 'Vindemiatrix', label: 'Vindemiatrix — Gentle' },
    { id: 'Aoede', label: 'Aoede — Breezy' },
    { id: 'Puck', label: 'Puck — Upbeat' },
    { id: 'Zephyr', label: 'Zephyr — Bright' },
    { id: 'Orus', label: 'Orus — Firm' },
    { id: 'Achird', label: 'Achird — Friendly' },
    { id: 'Gacrux', label: 'Gacrux — Mature' }
  ];

  const DELIVERY_STYLES = [
    {
      id: 'calm_assistive',
      label: 'Calm Assistive',
      prompt: 'calm, steady, clear, and helpful wearable assistant'
    },
    {
      id: 'crisp_direct',
      label: 'Crisp & Direct',
      prompt: 'concise, neutral, crisp, and well-articulated'
    },
    {
      id: 'warm_reassuring',
      label: 'Warm & Reassuring',
      prompt: 'warm, friendly, and reassuring'
    },
    {
      id: 'urgent_alert',
      label: 'Urgent Safety Alert',
      prompt: 'clear, alert, and urgent safety warning without panicking'
    }
  ];

  const HAPTIC_PATTERNS = [
    { id: 0, name: 'Solid Pulse', short: 'Solid' },
    { id: 1, name: 'Double Tap (Ack)', short: '2x Tap' },
    { id: 2, name: 'Triple Warning', short: '3x Warn' },
    { id: 3, name: 'Ramp Up', short: 'Ramp' },
    { id: 4, name: 'Heartbeat', short: 'Heart' },
    { id: 5, name: 'Sweep Left -> Right', short: 'L->R' },
    { id: 6, name: 'Sweep Right -> Left', short: 'R->L' }
  ];

  const SPATIAL_CHIPS = {
    en: [
      '12 o\'clock', '2 o\'clock', '3 o\'clock', '6 o\'clock', '9 o\'clock', '10 o\'clock',
      'On your left', 'On your right', 'Straight ahead', 'Behind the bread',
      'Edge of the plate', 'Stop!'
    ],
    fr: [
      '12 heures', '2 heures', '3 heures', '6 heures', '9 heures', '10 heures',
      'À votre gauche', 'À votre droite', 'Tout droit', 'Derrière le pain',
      'Au bord de l\'assiette', 'Stop !'
    ],
    de: [
      '12 Uhr', '2 Uhr', '3 Uhr', '6 Uhr', '9 Uhr', '10 Uhr',
      'Links von Ihnen', 'Rechts von Ihnen', 'Geradeaus', 'Hinter dem Brot',
      'Am Tellerrand', 'Stopp!'
    ]
  };

  /**
   * Quick-Response PB&J Cue Bank
   * Categories: navigate (Phase 1), find (Phase 2), make (Phase 3), system
   * Each cue provides 3 verbosity variants (terse / balanced / verbose) in EN / FR / DE
   * plus an optional suggested haptic cue.
   */
  const CUE_BANK = [
    // ==================== PHASE 1: NAVIGATE ====================
    {
      id: 'nav_table_ahead',
      category: 'navigate',
      tag: 'Table',
      haptic: { side: 'both', intensity: 110, durationMs: 220, patternId: 0 },
      label: { en: 'Table Ahead', fr: 'Table devant', de: 'Tisch voraus' },
      text: {
        en: {
          terse: 'Table. 4 steps, 12 o\'clock.',
          balanced: 'Table is four steps straight ahead.',
          verbose: 'Alright, the table is right ahead of you, about four easy steps forward, with your chair waiting in front of it.'
        },
        fr: {
          terse: 'Table. 4 pas, 12 heures.',
          balanced: 'La table est à quatre pas droit devant.',
          verbose: 'Très bien, la table se trouve juste devant vous, à environ quatre petits pas, avec la chaise prête en face.'
        },
        de: {
          terse: 'Tisch. 4 Schritte, 12 Uhr.',
          balanced: 'Der Tisch ist vier Schritte geradeaus.',
          verbose: 'Also, der Tisch steht direkt vor Ihnen, etwa vier ruhige Schritte voraus, und der Stuhl wartet schon davor.'
        }
      }
    },
    {
      id: 'nav_chair_pulled_left',
      category: 'navigate',
      tag: 'Hazard L',
      haptic: { side: 'left', intensity: 210, durationMs: 450, patternId: 2 },
      label: { en: 'Chair Pulled Out (L)', fr: 'Chaise tirée (G)', de: 'Stuhl herausgezogen (L)' },
      text: {
        en: {
          terse: 'Hazard. Chair pulled out, 10 o\'clock.',
          balanced: 'A chair is pulled out on your left.',
          verbose: 'Just a quick heads-up, someone left a chair pulled out on your left about two steps ahead, so ease around it.'
        },
        fr: {
          terse: 'Obstacle. Chaise sortie, 10 heures.',
          balanced: 'Une chaise est tirée sur votre gauche.',
          verbose: 'Petit avertissement : une chaise a été laissée tirée sur votre gauche à deux pas, contournez-la doucement.'
        },
        de: {
          terse: 'Gefahr. Stuhl herausgezogen, 10 Uhr.',
          balanced: 'Ein Stuhl ist links herausgezogen.',
          verbose: 'Kurzer Hinweis: Links steht etwa zwei Schritte vor Ihnen ein Stuhl im Weg, gehen Sie einfach leicht rechts vorbei.'
        }
      }
    },
    {
      id: 'nav_chair_locate',
      category: 'navigate',
      tag: 'Chair',
      haptic: { side: 'left', intensity: 130, durationMs: 300, patternId: 1 },
      label: { en: 'Chair 2m Left', fr: 'Chaise 2m gauche', de: 'Stuhl 2m links' },
      text: {
        en: {
          terse: 'Chair. 2 meters, 10 o\'clock.',
          balanced: 'Chair located two meters ahead on your left.',
          verbose: 'Your seat is right over there, about two meters ahead and slightly to your left at ten o\'clock.'
        },
        fr: {
          terse: 'Chaise. 2 mètres, 10 heures.',
          balanced: 'Chaise située deux mètres devant à gauche.',
          verbose: 'Votre chaise se trouve juste là-bas, à environ deux mètres devant vous et un peu sur votre gauche, à dix heures.'
        },
        de: {
          terse: 'Stuhl. 2 Meter, 10 Uhr.',
          balanced: 'Stuhl zwei Meter voraus auf der linken Seite.',
          verbose: 'Ihr Stuhl steht genau dort vorn, etwa zwei Meter voraus und leicht links auf zehn Uhr.'
        }
      }
    },
    {
      id: 'nav_obstacle_left',
      category: 'navigate',
      tag: 'Warn L',
      haptic: { side: 'left', intensity: 230, durationMs: 500, patternId: 2 },
      label: { en: 'Obstacle Left', fr: 'Obstacle gauche', de: 'Hindernis links' },
      text: {
        en: {
          terse: 'Obstacle, 9 o\'clock. Step right.',
          balanced: 'Obstacle on your left. Step right.',
          verbose: 'Watch your left side — there is something in the way right next to you, so take a small step to the right.'
        },
        fr: {
          terse: 'Obstacle, 9 heures. Décalez droite.',
          balanced: 'Obstacle à gauche. Décalez à droite.',
          verbose: 'Faites attention sur votre gauche — quelque chose bloque juste à côté de vous, décalez-vous d\'un petit pas à droite.'
        },
        de: {
          terse: 'Hindernis, 9 Uhr. Rechts ausweichen.',
          balanced: 'Hindernis links. Gehen Sie etwas rechts.',
          verbose: 'Achten Sie auf Ihre linke Seite — da steht etwas direkt neben Ihnen, machen Sie einfach einen kleinen Schritt nach rechts.'
        }
      }
    },
    {
      id: 'nav_obstacle_right',
      category: 'navigate',
      tag: 'Warn R',
      haptic: { side: 'right', intensity: 230, durationMs: 500, patternId: 2 },
      label: { en: 'Obstacle Right', fr: 'Obstacle droite', de: 'Hindernis rechts' },
      text: {
        en: {
          terse: 'Obstacle, 3 o\'clock. Step left.',
          balanced: 'Obstacle on your right. Step left.',
          verbose: 'Watch your right side — there is something in your path right next to you, so take a small step to the left.'
        },
        fr: {
          terse: 'Obstacle, 3 heures. Décalez gauche.',
          balanced: 'Obstacle à droite. Décalez à gauche.',
          verbose: 'Faites attention sur votre droite — quelque chose gêne juste à côté de vous, décalez-vous d\'un petit pas à gauche.'
        },
        de: {
          terse: 'Hindernis, 3 Uhr. Links ausweichen.',
          balanced: 'Hindernis rechts. Gehen Sie etwas links.',
          verbose: 'Achten Sie auf Ihre rechte Seite — da steht etwas direkt neben Ihnen, machen Sie einen kleinen Schritt nach links.'
        }
      }
    },
    {
      id: 'nav_path_clear',
      category: 'navigate',
      tag: 'Clear',
      haptic: null,
      label: { en: 'Path Clear', fr: 'Voie libre', de: 'Weg frei' },
      text: {
        en: {
          terse: 'Path clear. 12 o\'clock.',
          balanced: 'Path is clear straight ahead.',
          verbose: 'Everything in front of you looks completely clear, so you are good to keep walking straight ahead.'
        },
        fr: {
          terse: 'Voie libre. 12 heures.',
          balanced: 'La voie est libre droit devant.',
          verbose: 'Tout est bien dégagé devant vous, vous pouvez continuer tout droit tranquillement.'
        },
        de: {
          terse: 'Weg frei. 12 Uhr.',
          balanced: 'Der Weg geradeaus ist frei.',
          verbose: 'Vor Ihnen ist alles frei, Sie können also ganz entspannt geradeaus weitergehen.'
        }
      }
    },
    {
      id: 'nav_stop_immediately',
      category: 'navigate',
      tag: 'STOP',
      haptic: { side: 'both', intensity: 255, durationMs: 550, patternId: 2 },
      label: { en: 'Stop Immediately', fr: 'Stop immédiat', de: 'Sofort stoppen' },
      text: {
        en: {
          terse: 'Stop. Obstacle, 12 o\'clock.',
          balanced: 'Stop! Hazard directly ahead.',
          verbose: 'Hold on, stop right there for a second — there is something right in front of you.'
        },
        fr: {
          terse: 'Stop. Obstacle, 12 heures.',
          balanced: 'Stop ! Obstacle juste devant.',
          verbose: 'Attendez, arrêtez-vous un instant — il y a quelque chose juste devant vous.'
        },
        de: {
          terse: 'Stopp. Hindernis, 12 Uhr.',
          balanced: 'Stopp! Hindernis direkt voraus.',
          verbose: 'Moment, bleiben Sie kurz stehen — direkt vor Ihnen steht ein Hindernis.'
        }
      }
    },
    {
      id: 'nav_reached_chair',
      category: 'navigate',
      tag: 'Arrived',
      haptic: { side: 'both', intensity: 140, durationMs: 250, patternId: 1 },
      label: { en: 'At Table & Chair', fr: 'À table / chaise', de: 'Am Tisch / Stuhl' },
      text: {
        en: {
          terse: 'Chair reached. Table ahead.',
          balanced: 'You reached the chair. Table is directly in front.',
          verbose: 'Perfect, you are right at the chair now. Go ahead and take a seat — the table with everything on it is right in front of you.'
        },
        fr: {
          terse: 'Chaise atteinte. Table devant.',
          balanced: 'Vous êtes à la chaise. La table est juste devant.',
          verbose: 'Parfait, vous êtes arrivé à la chaise. Vous pouvez vous asseoir — la table avec tout le nécessaire est juste devant vous.'
        },
        de: {
          terse: 'Stuhl erreicht. Tisch voraus.',
          balanced: 'Sie sind am Stuhl. Der Tisch ist direkt vor Ihnen.',
          verbose: 'Perfekt, Sie stehen direkt am Stuhl. Setzen Sie sich ruhig hin — der Tisch mit allen Sachen ist genau vor Ihnen.'
        }
      }
    },

    // ==================== PHASE 2: FIND ====================
    {
      id: 'find_table_overview',
      category: 'find',
      tag: 'Overview',
      haptic: null,
      label: { en: 'Table Layout Overview', fr: 'Aperçu table', de: 'Tischübersicht' },
      text: {
        en: {
          terse: 'Plate 6, bread 12, jars 10 to 2.',
          balanced: 'Plate at six o\'clock, bread at twelve, jars arranged across the top.',
          verbose: 'Here is how the table is set up: your plate is right in front of you at six o\'clock, the sliced bread is ahead at twelve o\'clock, and the jars are lined up along the back between ten and two.'
        },
        fr: {
          terse: 'Assiette 6h, pain 12h, pots 10h à 2h.',
          balanced: 'Assiette à six heures, pain à douze heures, pots disposés en haut.',
          verbose: 'Voici la disposition devant vous : votre assiette est tout près à six heures, le pain tranché est à douze heures, et les pots sont alignés derrière entre dix heures et deux heures.'
        },
        de: {
          terse: 'Teller 6, Brot 12, Gläser 10 bis 2.',
          balanced: 'Teller auf sechs Uhr, Brot auf zwölf Uhr, Gläser oben verteilt.',
          verbose: 'So sieht es auf dem Tisch aus: Ihr Teller steht direkt vor Ihnen auf sechs Uhr, das Brot liegt auf zwölf Uhr und die Gläser stehen hinten zwischen zehn und zwei Uhr.'
        }
      }
    },
    {
      id: 'find_pb_2oclock',
      category: 'find',
      tag: 'PB Jar',
      haptic: { side: 'right', intensity: 130, durationMs: 280, patternId: 1 },
      label: { en: 'Peanut Butter (2 o\'clock)', fr: 'Beurre cacahuète (2h)', de: 'Erdnussbutter (2 Uhr)' },
      text: {
        en: {
          terse: 'Peanut butter. 2 o\'clock.',
          balanced: 'Peanut butter at two o\'clock, behind the bread.',
          verbose: 'The peanut butter jar is over on your right at two o\'clock, sitting just behind the bread board.'
        },
        fr: {
          terse: 'Beurre de cacahuète. 2 heures.',
          balanced: 'Beurre de cacahuète à deux heures, derrière le pain.',
          verbose: 'Le pot de beurre de cacahuète se trouve sur votre droite à deux heures, posé juste derrière la planche à pain.'
        },
        de: {
          terse: 'Erdnussbutter. 2 Uhr.',
          balanced: 'Erdnussbutter auf zwei Uhr, hinter dem Brot.',
          verbose: 'Das Glas mit der Erdnussbutter steht rechts auf zwei Uhr, gleich hinter dem Holzbrett mit dem Brot.'
        }
      }
    },
    {
      id: 'find_jelly_10oclock',
      category: 'find',
      tag: 'Jelly Jar',
      haptic: { side: 'left', intensity: 130, durationMs: 280, patternId: 1 },
      label: { en: 'Jelly Jar (10 o\'clock)', fr: 'Confiture (10h)', de: 'Marmelade (10 Uhr)' },
      text: {
        en: {
          terse: 'Jelly. 10 o\'clock.',
          balanced: 'Strawberry jelly is at ten o\'clock, left of bread.',
          verbose: 'You will find the strawberry jelly jar over on your left at ten o\'clock, right next to the bread.'
        },
        fr: {
          terse: 'Confiture. 10 heures.',
          balanced: 'Confiture à dix heures, à gauche du pain.',
          verbose: 'Vous trouverez le pot de confiture de fraises sur votre gauche à dix heures, juste à côté du pain.'
        },
        de: {
          terse: 'Marmelade. 10 Uhr.',
          balanced: 'Marmelade auf zehn Uhr, links vom Brot.',
          verbose: 'Die Erdbeermarmelade steht links drüben auf zehn Uhr, gleich neben dem Brotbrett.'
        }
      }
    },
    {
      id: 'find_bread_12oclock',
      category: 'find',
      tag: 'Bread',
      haptic: { side: 'both', intensity: 110, durationMs: 200, patternId: 0 },
      label: { en: 'Bread (12 o\'clock)', fr: 'Pain (12h)', de: 'Brot (12 Uhr)' },
      text: {
        en: {
          terse: 'Bread. 12 o\'clock.',
          balanced: 'Sliced bread is at twelve o\'clock, above the plate.',
          verbose: 'The sliced bread is straight ahead of you at twelve o\'clock on the wooden board, just above your plate.'
        },
        fr: {
          terse: 'Pain. 12 heures.',
          balanced: 'Le pain tranché est à douze heures, devant l\'assiette.',
          verbose: 'Le pain tranché est juste devant vous à douze heures sur la planche en bois, au-dessus de l\'assiette.'
        },
        de: {
          terse: 'Brot. 12 Uhr.',
          balanced: 'Brot auf zwölf Uhr, über dem Teller.',
          verbose: 'Das geschnittene Brot liegt direkt vor Ihnen auf zwölf Uhr auf dem Holzbrett, knapp über Ihrem Teller.'
        }
      }
    },
    {
      id: 'find_warn_chocolate',
      category: 'find',
      tag: 'Distractor',
      haptic: { side: 'both', intensity: 210, durationMs: 420, patternId: 2 },
      label: { en: 'Warn: Chocolate Spread', fr: 'Attention : Chocolat', de: 'Warnung: Schokoaufstrich' },
      text: {
        en: {
          terse: 'Alert. Chocolate spread, not peanut butter.',
          balanced: 'That jar is chocolate spread, not peanut butter.',
          verbose: 'Hold on a second — that jar you are touching is actually the chocolate spread, not the peanut butter. The peanut butter is over to your right at two o\'clock.'
        },
        fr: {
          terse: 'Alerte. Pâte chocolat, pas cacahuète.',
          balanced: 'Ce pot est de la pâte à tartiner chocolat.',
          verbose: 'Attendez une seconde — le pot que vous touchez est en fait la pâte au chocolat, pas le beurre de cacahuète. Le beurre de cacahuète est un peu plus à droite à deux heures.'
        },
        de: {
          terse: 'Warnung. Schokoaufstrich, keine Erdnussbutter.',
          balanced: 'Das ist Schokoaufstrich, keine Erdnussbutter.',
          verbose: 'Moment kurz — das Glas in Ihrer Hand ist Schokoaufstrich, nicht die Erdnussbutter. Die Erdnussbutter steht etwas weiter rechts auf zwei Uhr.'
        }
      }
    },
    {
      id: 'find_warn_almond_mayo',
      category: 'find',
      tag: 'Distractor',
      haptic: { side: 'both', intensity: 210, durationMs: 420, patternId: 2 },
      label: { en: 'Warn: Almond / Mayo', fr: 'Attention : Amande / Mayo', de: 'Warnung: Mandel / Mayo' },
      text: {
        en: {
          terse: 'Alert. Distractor jar.',
          balanced: 'That is almond butter or mayo, not a target jar.',
          verbose: 'Careful, that one is a look-alike jar — almond butter or mayonnaise — so you can leave it and reach for the next jar over.'
        },
        fr: {
          terse: 'Alerte. Pot distracteur.',
          balanced: 'C\'est du beurre d\'amande ou mayonnaise, pas le bon pot.',
          verbose: 'Attention, celui-ci est un faux ami — purée d\'amande ou mayonnaise — vous pouvez le laisser et prendre le pot voisin.'
        },
        de: {
          terse: 'Warnung. Falsches Glas.',
          balanced: 'Das ist Mandelmus oder Mayonnaise, nicht das Zielglas.',
          verbose: 'Vorsicht, das ist ein Verwechslungsglas — Mandelmus oder Mayonnaise — lassen Sie es stehen und greifen Sie zum Glas daneben.'
        }
      }
    },
    {
      id: 'find_confirm_item',
      category: 'find',
      tag: 'Confirm',
      haptic: { side: 'both', intensity: 120, durationMs: 250, patternId: 1 },
      label: { en: 'Confirm Correct Jar', fr: 'Confirmer bon pot', de: 'Richtiges Glas bestätigen' },
      text: {
        en: {
          terse: 'Target confirmed.',
          balanced: 'Yes, that is the correct jar.',
          verbose: 'Yep, that is the right one! You have got the correct jar in your hand.'
        },
        fr: {
          terse: 'Cible confirmée.',
          balanced: 'Oui, c\'est le bon pot.',
          verbose: 'Oui, c\'est bien celui-là ! Vous tenez le bon pot dans la main.'
        },
        de: {
          terse: 'Ziel bestätigt.',
          balanced: 'Ja, das ist das richtige Glas.',
          verbose: 'Ja genau, das ist es! Sie haben das richtige Glas in der Hand.'
        }
      }
    },
    {
      id: 'find_reach_closer',
      category: 'find',
      tag: 'Nudge',
      haptic: { side: 'right', intensity: 100, durationMs: 220, patternId: 0 },
      label: { en: 'Slightly Closer / Right', fr: 'Un peu plus à droite', de: 'Etwas näher / rechts' },
      text: {
        en: {
          terse: 'Shift 5 cm right.',
          balanced: 'Move your hand five centimeters to the right.',
          verbose: 'You are super close now — just slide your hand a couple inches to the right and you will feel it.'
        },
        fr: {
          terse: 'Décaler 5 cm droite.',
          balanced: 'Déplacez votre main de cinq centimètres à droite.',
          verbose: 'Vous y êtes presque — glissez simplement la main de quelques centimètres vers la droite et vous allez le toucher.'
        },
        de: {
          terse: '5 cm rechts.',
          balanced: 'Bewegen Sie die Hand fünf Zentimeter nach rechts.',
          verbose: 'Sie sind ganz nah dran — schieben Sie die Hand nur ein kleines Stück nach rechts, dann spüren Sie das Glas.'
        }
      }
    },

    // ==================== PHASE 3: MAKE ====================
    {
      id: 'make_knife_6oclock',
      category: 'make',
      tag: 'Knife',
      haptic: { side: 'right', intensity: 140, durationMs: 260, patternId: 1 },
      label: { en: 'Knife (6 o\'clock Plate)', fr: 'Couteau (6h assiette)', de: 'Messer (6 Uhr Teller)' },
      text: {
        en: {
          terse: 'Knife. 6 o\'clock, plate rim.',
          balanced: 'Knife is at six o\'clock on the edge of the plate.',
          verbose: 'The butter knife is resting right at six o\'clock on the front edge of your plate, with the handle pointing comfortably to your right.'
        },
        fr: {
          terse: 'Couteau. 6 heures, bord assiette.',
          balanced: 'Le couteau est à six heures au bord de l\'assiette.',
          verbose: 'Le couteau à beurre est posé à six heures sur le bord avant de votre assiette, le manche orienté vers votre droite.'
        },
        de: {
          terse: 'Messer. 6 Uhr, Tellerrand.',
          balanced: 'Das Messer liegt auf sechs Uhr am Tellerrand.',
          verbose: 'Das Buttermesser liegt auf sechs Uhr am vorderen Rand Ihres Tellers, der Griff zeigt griffbereit nach rechts.'
        }
      }
    },
    {
      id: 'make_plate_center',
      category: 'make',
      tag: 'Plate',
      haptic: null,
      label: { en: 'Plate Position', fr: 'Position assiette', de: 'Tellerposition' },
      text: {
        en: {
          terse: 'Plate. 6 o\'clock center.',
          balanced: 'The plate is centered directly in front of you.',
          verbose: 'Your plate is right in the middle in front of your hands at six o\'clock, ready whenever you are.'
        },
        fr: {
          terse: 'Assiette. 6 heures centre.',
          balanced: 'L\'assiette est centrée droit devant vous.',
          verbose: 'Votre assiette est posée bien au centre devant vos mains, à six heures.'
        },
        de: {
          terse: 'Teller. 6 Uhr Mitte.',
          balanced: 'Der Teller steht zentriert direkt vor Ihnen.',
          verbose: 'Ihr Teller steht genau mittig vor Ihren Händen auf sechs Uhr.'
        }
      }
    },
    {
      id: 'make_pb_applied',
      category: 'make',
      tag: 'PB Done',
      haptic: { side: 'both', intensity: 120, durationMs: 240, patternId: 1 },
      label: { en: 'PB Applied', fr: 'Cacahuète étalée', de: 'Erdnussbutter fertig' },
      text: {
        en: {
          terse: 'PB: applied.',
          balanced: 'Peanut butter successfully applied to slice one.',
          verbose: 'Nice work, the peanut butter looks nicely spread across the first slice of bread.'
        },
        fr: {
          terse: 'Cacahuète : appliquée.',
          balanced: 'Beurre de cacahuète appliqué sur la première tranche.',
          verbose: 'Bien joué, le beurre de cacahuète est bien étalé sur toute la première tranche de pain.'
        },
        de: {
          terse: 'Erdnussbutter: aufgetragen.',
          balanced: 'Erdnussbutter erfolgreich auf Scheibe eins verteilt.',
          verbose: 'Sehr schön, die Erdnussbutter ist gleichmäßig auf der ersten Brotscheibe verteilt.'
        }
      }
    },
    {
      id: 'make_jelly_applied',
      category: 'make',
      tag: 'Jelly Done',
      haptic: { side: 'both', intensity: 120, durationMs: 240, patternId: 1 },
      label: { en: 'Jelly Applied', fr: 'Confiture étalée', de: 'Marmelade fertig' },
      text: {
        en: {
          terse: 'Jelly: applied.',
          balanced: 'Jelly successfully applied to slice two.',
          verbose: 'Awesome, the strawberry jelly is spread evenly on the second slice — you can put the sandwich together now.'
        },
        fr: {
          terse: 'Confiture : appliquée.',
          balanced: 'Confiture appliquée sur la deuxième tranche.',
          verbose: 'Super, la confiture est bien étalée sur la deuxième tranche — vous pouvez maintenant assembler le sandwich.'
        },
        de: {
          terse: 'Marmelade: aufgetragen.',
          balanced: 'Marmelade erfolgreich auf Scheibe zwei verteilt.',
          verbose: 'Prima, die Marmelade ist auf der zweiten Scheibe verteilt — Sie können die beiden Scheiben jetzt zusammensetzen.'
        }
      }
    },
    {
      id: 'make_lid_open',
      category: 'make',
      tag: 'Jar Open',
      haptic: null,
      label: { en: 'Jar Open / Scoop', fr: 'Pot ouvert / Prendre', de: 'Glas offen / Nehmen' },
      text: {
        en: {
          terse: 'Jar open. Upright.',
          balanced: 'The jar is open and upright in front of you.',
          verbose: 'The lid is off and the jar is sitting steady right in front of your hand, ready whenever you want to scoop.'
        },
        fr: {
          terse: 'Pot ouvert. Stable.',
          balanced: 'Le pot est ouvert et stable devant vous.',
          verbose: 'Le couvercle est bien enlevé et le pot ouvert reste stable devant votre main, prêt pour prendre avec le couteau.'
        },
        de: {
          terse: 'Glas offen. Stabil.',
          balanced: 'Das Glas ist offen und steht stabil vor Ihnen.',
          verbose: 'Der Deckel ist ab und das Glas steht sicher vor Ihrer Hand, bereit zum Eintauchen.'
        }
      }
    },
    {
      id: 'make_knife_safety',
      category: 'make',
      tag: 'Knife Tip',
      haptic: { side: 'right', intensity: 170, durationMs: 320, patternId: 2 },
      label: { en: 'Watch Knife Blade', fr: 'Attention lame couteau', de: 'Achtung Messerklinge' },
      text: {
        en: {
          terse: 'Caution. Blade right edge.',
          balanced: 'Mind the knife near the edge of the plate.',
          verbose: 'Just a quick reminder, the butter knife is resting near the right side of the plate with the blade facing away from you.'
        },
        fr: {
          terse: 'Attention. Lame bord droit.',
          balanced: 'Attention au couteau près du bord droit.',
          verbose: 'Petit rappel, le couteau repose près du bord droit de l\'assiette avec la lame tournée vers l\'extérieur.'
        },
        de: {
          terse: 'Vorsicht. Klinge rechter Rand.',
          balanced: 'Achten Sie auf das Messer am rechten Tellerrand.',
          verbose: 'Kurzer Hinweis: Das Messer liegt am rechten Rand Ihres Tellers, die Klinge zeigt nach außen.'
        }
      }
    },
    {
      id: 'make_complete',
      category: 'make',
      tag: 'Complete',
      haptic: { side: 'both', intensity: 150, durationMs: 400, patternId: 4 },
      label: { en: 'Sandwich Complete!', fr: 'Sandwich terminé !', de: 'Sandwich fertig!' },
      text: {
        en: {
          terse: 'Task complete. Sandwich on plate.',
          balanced: 'PB and J sandwich assembled cleanly on your plate.',
          verbose: 'All done! Both slices are lined up neatly and your peanut butter and jelly sandwich is ready on the plate.'
        },
        fr: {
          terse: 'Tâche terminée. Sandwich sur assiette.',
          balanced: 'Sandwich PB&J assemblé proprement dans votre assiette.',
          verbose: 'Et voilà, c\'est terminé ! Les deux tranches sont bien alignées et votre sandwich vous attend dans l\'assiette.'
        },
        de: {
          terse: 'Aufgabe beendet. Sandwich auf Teller.',
          balanced: 'PB&J-Sandwich sauber auf Ihrem Teller fertiggestellt.',
          verbose: 'Geschafft! Beide Scheiben liegen sauber aufeinander und Ihr fertiges Sandwich liegt direkt vor Ihnen auf dem Teller.'
        }
      }
    },

    // ==================== SYSTEM & POINTING PROBES ====================
    {
      id: 'sys_listening',
      category: 'system',
      tag: 'Ack',
      haptic: { side: 'right', intensity: 120, durationMs: 140, patternId: 0 },
      label: { en: 'Listening / Ready', fr: 'À l\'écoute', de: 'Ich höre zu' },
      text: {
        en: {
          terse: 'Ready.',
          balanced: 'Listening. What do you need?',
          verbose: 'I am here and listening — what would you like me to check for you?'
        },
        fr: {
          terse: 'Prêt.',
          balanced: 'Je vous écoute.',
          verbose: 'Je suis là et je vous écoute — qu\'est-ce que vous aimeriez vérifier ?'
        },
        de: {
          terse: 'Bereit.',
          balanced: 'Ich höre zu. Wie kann ich helfen?',
          verbose: 'Ich bin da und höre zu — was soll ich mir für Sie anschauen?'
        }
      }
    },
    {
      id: 'sys_scanning',
      category: 'system',
      tag: 'Scan',
      haptic: { side: 'both', intensity: 85, durationMs: 300, patternId: 5 },
      label: { en: 'Scanning — Hold Still', fr: 'Analyse en cours', de: 'Scanne — bitte halten' },
      text: {
        en: {
          terse: 'Scanning. Hold.',
          balanced: 'Scanning scene, hold your head steady.',
          verbose: 'Give me just a second to take a look at what is in front of you — try to keep your head steady.'
        },
        fr: {
          terse: 'Analyse. Fixe.',
          balanced: 'Analyse en cours, restez immobile.',
          verbose: 'Laissez-moi une petite seconde pour regarder ce qu\'il y a devant vous — gardez la tête stable.'
        },
        de: {
          terse: 'Scanne. Halten.',
          balanced: 'Szene wird gescannt, Kopf ruhig halten.',
          verbose: 'Geben Sie mir kurz eine Sekunde zum Schauen — halten Sie den Kopf einfach kurz ruhig.'
        }
      }
    },
    {
      id: 'sys_point_down',
      category: 'system',
      tag: 'Pointing',
      haptic: null,
      label: { en: 'Tilt Head Slightly Down', fr: 'Baisser un peu la tête', de: 'Kopf leicht senken' },
      text: {
        en: {
          terse: 'Pitch head down 10 degrees.',
          balanced: 'Tilt your head slightly downward toward the table.',
          verbose: 'I cannot quite see the tabletop from this angle yet — could you tilt your chin down just a little bit?'
        },
        fr: {
          terse: 'Incliner tête bas 10 degrés.',
          balanced: 'Inclinez légèrement la tête vers la table.',
          verbose: 'Je ne vois pas encore bien la table sous cet angle — pouvez-vous baisser un tout petit peu le menton ?'
        },
        de: {
          terse: 'Kopf 10 Grad senken.',
          balanced: 'Neigen Sie den Kopf leicht nach unten.',
          verbose: 'Aus diesem Winkel sehe ich die Tischfläche noch nicht richtig — neigen Sie das Kinn einfach ein kleines Stück nach unten.'
        }
      }
    },
    {
      id: 'sys_point_left',
      category: 'system',
      tag: 'Pointing L',
      haptic: { side: 'left', intensity: 120, durationMs: 260, patternId: 0 },
      label: { en: 'Turn Head Slightly Left', fr: 'Tourner tête à gauche', de: 'Kopf leicht links' },
      text: {
        en: {
          terse: 'Yaw head left 10 degrees.',
          balanced: 'Turn your head slightly to the left.',
          verbose: 'It is just off to the left edge of my view — turn your head slightly left so I can center on it.'
        },
        fr: {
          terse: 'Tourner tête gauche 10 degrés.',
          balanced: 'Tournez légèrement la tête vers la gauche.',
          verbose: 'L\'objet est tout au bord gauche — tournez un peu la tête vers la gauche pour que je puisse bien le centrer.'
        },
        de: {
          terse: 'Kopf 10 Grad links.',
          balanced: 'Drehen Sie den Kopf leicht nach links.',
          verbose: 'Das ist gerade am linken Rand meines Blickfelds — drehen Sie den Kopf einfach ein bisschen nach links.'
        }
      }
    },
    {
      id: 'sys_point_right',
      category: 'system',
      tag: 'Pointing R',
      haptic: { side: 'right', intensity: 120, durationMs: 260, patternId: 0 },
      label: { en: 'Turn Head Slightly Right', fr: 'Tourner tête à droite', de: 'Kopf leicht rechts' },
      text: {
        en: {
          terse: 'Yaw head right 10 degrees.',
          balanced: 'Turn your head slightly to the right.',
          verbose: 'It is just off to the right edge of my view — turn your head slightly right so I can see it clearly.'
        },
        fr: {
          terse: 'Tourner tête droite 10 degrés.',
          balanced: 'Tournez légèrement la tête vers la droite.',
          verbose: 'L\'objet est tout au bord droit — tournez un peu la tête vers la droite pour que je le voie bien.'
        },
        de: {
          terse: 'Kopf 10 Grad rechts.',
          balanced: 'Drehen Sie den Kopf leicht nach rechts.',
          verbose: 'Das liegt gerade am rechten Rand meines Blickfelds — drehen Sie den Kopf einfach ein bisschen nach rechts.'
        }
      }
    },
    {
      id: 'sys_not_found',
      category: 'system',
      tag: 'Retry',
      haptic: null,
      label: { en: 'Not Visible / Try Again', fr: 'Non visible / Réessayer', de: 'Nicht sichtbar / Neu' },
      text: {
        en: {
          terse: 'Not in frame. Scan slowly.',
          balanced: 'Not in frame yet. Scan slowly across the table.',
          verbose: 'I do not see that in view just yet — try slowly sweeping your head across the table so I can spot it.'
        },
        fr: {
          terse: 'Hors champ. Balayer lentement.',
          balanced: 'Pas encore visible. Balayez lentement la table.',
          verbose: 'Je ne le vois pas encore dans le champ — balayez tout doucement la table du regard pour que je puisse le repérer.'
        },
        de: {
          terse: 'Nicht im Bild. Langsam scannen.',
          balanced: 'Noch nicht im Bild. Langsam über den Tisch scannen.',
          verbose: 'Ich habe es noch nicht im Blick — schauen Sie einfach langsam einmal über den Tisch, dann finde ich es gleich.'
        }
      }
    }
  ];

  // Controlled Evaluation Plan — Document 1: NASA-TLX (20-point scale)
  const NASA_TLX_ITEMS = [
    {
      id: 'mental',
      title: '1. Mental Demand',
      question: 'How much mental and perceptual activity was required?',
      lowLabel: 'Low',
      highLabel: 'High'
    },
    {
      id: 'physical',
      title: '2. Physical Demand',
      question: 'How much physical activity was required to walk/prepare?',
      lowLabel: 'Low',
      highLabel: 'High'
    },
    {
      id: 'temporal',
      title: '3. Temporal Demand',
      question: 'How much time pressure or frantic pace did you feel?',
      lowLabel: 'Low',
      highLabel: 'High'
    },
    {
      id: 'performance',
      title: '4. Performance',
      question: 'How successful were you in accomplishing the goals?',
      lowLabel: 'Perfect',
      highLabel: 'Failure'
    },
    {
      id: 'effort',
      title: '5. Effort',
      question: 'How hard did you work to reach your performance level?',
      lowLabel: 'Low',
      highLabel: 'High'
    },
    {
      id: 'frustration',
      title: '6. Frustration Level',
      question: 'How stressed, irritated, or annoyed did you feel?',
      lowLabel: 'Low',
      highLabel: 'High'
    }
  ];

  // Controlled Evaluation Plan — Document 2: SUS (verbatim 10 statements)
  const SUS_ITEMS = [
    {
      id: 1,
      polarity: 'odd',
      text: 'I think that I would like to use this visual aid hardware frequently for daily navigation.'
    },
    {
      id: 2,
      polarity: 'even',
      text: 'I found the visual aid hardware unnecessarily complex to use during the test.'
    },
    {
      id: 3,
      polarity: 'odd',
      text: 'I thought the visual aid hardware was easy to use.'
    },
    {
      id: 4,
      polarity: 'even',
      text: 'I think that I would need the support of a technical person to be able to use this device.'
    },
    {
      id: 5,
      polarity: 'odd',
      text: 'I found the various functions in this system were well integrated.'
    },
    {
      id: 6,
      polarity: 'even',
      text: 'I thought there was too much inconsistency in how the system guided or responded.'
    },
    {
      id: 7,
      polarity: 'odd',
      text: 'I would imagine that most people would learn to use this device very quickly.'
    },
    {
      id: 8,
      polarity: 'even',
      text: 'I found the visual aid hardware very cumbersome/awkward to wear and use.'
    },
    {
      id: 9,
      polarity: 'odd',
      text: 'I felt very confident using the visual aid hardware to find items and navigate.'
    },
    {
      id: 10,
      polarity: 'even',
      text: 'I needed to learn a lot of things before I could get going with this system.'
    }
  ];

  const ERGONOMICS_PRESSURE_POINTS = [
    { id: 'nose_eog', label: 'Nose bridge / EOG nose pads' },
    { id: 'left_temple', label: 'Left temple / vibrator housing' },
    { id: 'right_temple', label: 'Right temple / vibrator housing' },
    { id: 'behind_ears', label: 'Behind ears / ear hooks' },
    { id: 'front_heavy', label: 'Front-heavy / slipping down' },
    { id: 'vibration_discomfort', label: 'Vibration buzz / skin tickle' }
  ];

  global.CYCLOPS_DATA = {
    GEMINI_TTS_MODELS,
    GEMINI_VOICES,
    DELIVERY_STYLES,
    HAPTIC_PATTERNS,
    SPATIAL_CHIPS,
    CUE_BANK,
    NASA_TLX_ITEMS,
    SUS_ITEMS,
    ERGONOMICS_PRESSURE_POINTS
  };
})(window);
