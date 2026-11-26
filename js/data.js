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
          terse: 'Table, four steps ahead.',
          balanced: 'Table is four steps straight ahead.',
          verbose: 'The dining table is directly in front of you, about four steps ahead, with the chair facing you.'
        },
        fr: {
          terse: 'Table, quatre pas devant.',
          balanced: 'La table est à quatre pas droit devant.',
          verbose: 'La table se trouve directement devant vous, à environ quatre pas, avec la chaise face à vous.'
        },
        de: {
          terse: 'Tisch, vier Schritte voraus.',
          balanced: 'Der Tisch ist vier Schritte geradeaus.',
          verbose: 'Der Tisch befindet sich direkt vor Ihnen, etwa vier Schritte voraus, der Stuhl steht bereit.'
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
          terse: 'Chair pulled out left.',
          balanced: 'A chair is pulled out on your left.',
          verbose: 'Caution: a chair is pulled out into your path on your left side, about two steps ahead.'
        },
        fr: {
          terse: 'Chaise sortie à gauche.',
          balanced: 'Une chaise est tirée sur votre gauche.',
          verbose: 'Attention : une chaise est tirée dans votre passage sur votre gauche, à environ deux pas.'
        },
        de: {
          terse: 'Stuhl links herausgezogen.',
          balanced: 'Ein Stuhl ist links herausgezogen.',
          verbose: 'Vorsicht: Ein Stuhl steht links in Ihrem Weg, etwa zwei Schritte vor Ihnen.'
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
          terse: 'Chair, two meters left.',
          balanced: 'Chair located two meters ahead on your left.',
          verbose: 'Your seat is located two meters ahead at ten o\'clock, slightly to your left.'
        },
        fr: {
          terse: 'Chaise, deux mètres à gauche.',
          balanced: 'Chaise située deux mètres devant à gauche.',
          verbose: 'Votre chaise se trouve à deux mètres devant à dix heures, légèrement sur votre gauche.'
        },
        de: {
          terse: 'Stuhl, zwei Meter links.',
          balanced: 'Stuhl zwei Meter voraus auf der linken Seite.',
          verbose: 'Ihr Stuhl befindet sich zwei Meter voraus auf zehn Uhr, leicht links von Ihnen.'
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
          terse: 'Obstacle left.',
          balanced: 'Obstacle on your left. Step right.',
          verbose: 'Watch out, there is an obstacle directly to your left. Take one small step to the right.'
        },
        fr: {
          terse: 'Obstacle à gauche.',
          balanced: 'Obstacle à gauche. Décalez à droite.',
          verbose: 'Attention, il y a un obstacle sur votre gauche. Faites un petit pas vers la droite.'
        },
        de: {
          terse: 'Hindernis links.',
          balanced: 'Hindernis links. Gehen Sie etwas rechts.',
          verbose: 'Achtung, links befindet sich ein Hindernis. Machen Sie einen kleinen Schritt nach rechts.'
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
          terse: 'Obstacle right.',
          balanced: 'Obstacle on your right. Step left.',
          verbose: 'Watch out, there is an obstacle directly to your right. Take one small step to the left.'
        },
        fr: {
          terse: 'Obstacle à droite.',
          balanced: 'Obstacle à droite. Décalez à gauche.',
          verbose: 'Attention, il y a un obstacle sur votre droite. Faites un petit pas vers la gauche.'
        },
        de: {
          terse: 'Hindernis rechts.',
          balanced: 'Hindernis rechts. Gehen Sie etwas links.',
          verbose: 'Achtung, rechts befindet sich ein Hindernis. Machen Sie einen kleinen Schritt nach links.'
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
          terse: 'Path clear.',
          balanced: 'Path is clear straight ahead.',
          verbose: 'The path in front of you is clear of obstacles; continue walking straight ahead.'
        },
        fr: {
          terse: 'Voie libre.',
          balanced: 'La voie est libre droit devant.',
          verbose: 'Le chemin devant vous est dégagé sans obstacle ; continuez tout droit.'
        },
        de: {
          terse: 'Weg frei.',
          balanced: 'Der Weg geradeaus ist frei.',
          verbose: 'Der Weg vor Ihnen ist frei von Hindernissen; gehen Sie einfach geradeaus weiter.'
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
          terse: 'Stop.',
          balanced: 'Stop! Hazard directly ahead.',
          verbose: 'Please stop moving right now; there is an obstacle directly in front of you.'
        },
        fr: {
          terse: 'Stop.',
          balanced: 'Stop ! Obstacle juste devant.',
          verbose: 'Arrêtez-vous immédiatement ; un obstacle se trouve juste devant vous.'
        },
        de: {
          terse: 'Stopp.',
          balanced: 'Stopp! Hindernis direkt voraus.',
          verbose: 'Bitte bleiben Sie sofort stehen; direkt vor Ihnen befindet sich ein Hindernis.'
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
          terse: 'At chair, table ahead.',
          balanced: 'You reached the chair. Table is directly in front.',
          verbose: 'You have arrived at the chair. You can sit down now; the table with the items is right in front of you.'
        },
        fr: {
          terse: 'À la chaise, table devant.',
          balanced: 'Vous êtes à la chaise. La table est juste devant.',
          verbose: 'Vous êtes arrivé devant la chaise. Vous pouvez vous asseoir ; la table est juste devant vous.'
        },
        de: {
          terse: 'Am Stuhl, Tisch davor.',
          balanced: 'Sie sind am Stuhl. Der Tisch ist direkt vor Ihnen.',
          verbose: 'Sie haben den Stuhl erreicht. Sie können sich setzen; der Tisch liegt direkt vor Ihnen.'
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
          verbose: 'On the table: your plate is right in front at six o\'clock, sliced bread is at twelve o\'clock, and four jars are spread between ten and two o\'clock.'
        },
        fr: {
          terse: 'Assiette 6h, pain 12h, pots 10h à 2h.',
          balanced: 'Assiette à six heures, pain à douze heures, pots disposés en haut.',
          verbose: 'Sur la table : votre assiette est à six heures, le pain tranché à douze heures, et les pots sont disposés entre dix heures et deux heures.'
        },
        de: {
          terse: 'Teller 6, Brot 12, Gläser 10 bis 2.',
          balanced: 'Teller auf sechs Uhr, Brot auf zwölf Uhr, Gläser oben verteilt.',
          verbose: 'Auf dem Tisch: Ihr Teller steht auf sechs Uhr, das Brot auf zwölf Uhr, und die Gläser stehen zwischen zehn und zwei Uhr.'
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
          terse: 'Peanut butter, two o\'clock.',
          balanced: 'Peanut butter at two o\'clock, behind the bread.',
          verbose: 'The peanut butter jar is at two o\'clock, just behind the bread board on your right side.'
        },
        fr: {
          terse: 'Beurre de cacahuète, deux heures.',
          balanced: 'Beurre de cacahuète à deux heures, derrière le pain.',
          verbose: 'Le pot de beurre de cacahuète se trouve à deux heures, juste derrière la planche à pain sur votre droite.'
        },
        de: {
          terse: 'Erdnussbutter, zwei Uhr.',
          balanced: 'Erdnussbutter auf zwei Uhr, hinter dem Brot.',
          verbose: 'Das Glas mit Erdnussbutter steht auf zwei Uhr, direkt hinter dem Brotbrett rechts.'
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
          terse: 'Jelly, ten o\'clock.',
          balanced: 'Strawberry jelly is at ten o\'clock, left of bread.',
          verbose: 'The strawberry jelly jar is at ten o\'clock on your left side, next to the cutting board.'
        },
        fr: {
          terse: 'Confiture, dix heures.',
          balanced: 'Confiture à dix heures, à gauche du pain.',
          verbose: 'Le pot de confiture est à dix heures sur votre gauche, juste à côté du pain.'
        },
        de: {
          terse: 'Marmelade, zehn Uhr.',
          balanced: 'Marmelade auf zehn Uhr, links vom Brot.',
          verbose: 'Das Marmeladenglas steht auf zehn Uhr auf Ihrer linken Seite neben dem Brot.'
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
          terse: 'Bread, twelve o\'clock.',
          balanced: 'Sliced bread is at twelve o\'clock, above the plate.',
          verbose: 'The loaf of sliced bread is directly ahead at twelve o\'clock on the wooden board above your plate.'
        },
        fr: {
          terse: 'Pain, douze heures.',
          balanced: 'Le pain tranché est à douze heures, devant l\'assiette.',
          verbose: 'Le pain tranché est droit devant à douze heures sur la planche au-dessus de votre assiette.'
        },
        de: {
          terse: 'Brot, zwölf Uhr.',
          balanced: 'Brot auf zwölf Uhr, über dem Teller.',
          verbose: 'Das geschnittene Brot liegt direkt auf zwölf Uhr auf dem Holzbrett über Ihrem Teller.'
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
          terse: 'Not PB. Chocolate spread.',
          balanced: 'That jar is chocolate spread, not peanut butter.',
          verbose: 'Careful, the jar you are touching at twelve o\'clock is chocolate spread, not peanut butter.'
        },
        fr: {
          terse: 'Pas cacahuète. Pâte chocolat.',
          balanced: 'Ce pot est de la pâte à tartiner chocolat.',
          verbose: 'Attention, le pot que vous touchez à douze heures est de la pâte au chocolat, pas du beurre de cacahuète.'
        },
        de: {
          terse: 'Keine Erdnussbutter. Schoko.',
          balanced: 'Das ist Schokoaufstrich, keine Erdnussbutter.',
          verbose: 'Vorsicht, das Glas auf zwölf Uhr ist Schokoaufstrich und nicht die Erdnussbutter.'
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
          terse: 'Distractor jar. Try next.',
          balanced: 'That is almond butter or mayo, not a target jar.',
          verbose: 'Wait, that is a distractor jar, almond butter or mayonnaise. Leave it and reach slightly to the side.'
        },
        fr: {
          terse: 'Mauvais pot. Essayez à côté.',
          balanced: 'C\'est du beurre d\'amande ou mayonnaise, pas le bon pot.',
          verbose: 'Attention, c\'est un pot distracteur, purée d\'amande ou mayonnaise. Laissez-le et cherchez à côté.'
        },
        de: {
          terse: 'Falsches Glas. Daneben.',
          balanced: 'Das ist Mandelmus oder Mayonnaise, nicht das Zielglas.',
          verbose: 'Vorsicht, das ist ein falsches Glas, Mandelmus oder Mayonnaise. Lassen Sie es stehen.'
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
          terse: 'Correct jar.',
          balanced: 'Yes, that is the correct jar.',
          verbose: 'Confirmed: you are holding the correct ingredient jar.'
        },
        fr: {
          terse: 'Bon pot.',
          balanced: 'Oui, c\'est le bon pot.',
          verbose: 'Confirmé : vous tenez bien le bon pot d\'ingrédient.'
        },
        de: {
          terse: 'Richtiges Glas.',
          balanced: 'Ja, das ist das richtige Glas.',
          verbose: 'Bestätigt: Sie halten das richtige Glas in der Hand.'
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
          terse: 'Five centimeters right.',
          balanced: 'Move your hand five centimeters to the right.',
          verbose: 'Your hand is very close; slide it about five centimeters to the right to touch the jar.'
        },
        fr: {
          terse: 'Cinq centimètres à droite.',
          balanced: 'Déplacez votre main de cinq centimètres à droite.',
          verbose: 'Votre main est très proche ; glissez-la d\'environ cinq centimètres vers la droite.'
        },
        de: {
          terse: 'Fünf Zentimeter rechts.',
          balanced: 'Bewegen Sie die Hand fünf Zentimeter nach rechts.',
          verbose: 'Ihre Hand ist ganz nah; bewegen Sie sie etwa fünf Zentimeter nach rechts zum Glas.'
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
          terse: 'Knife, six o\'clock edge.',
          balanced: 'Knife is at six o\'clock on the edge of the plate.',
          verbose: 'The butter knife is resting at six o\'clock on the front edge of your plate, handle facing right.'
        },
        fr: {
          terse: 'Couteau, bord six heures.',
          balanced: 'Le couteau est à six heures au bord de l\'assiette.',
          verbose: 'Le couteau se trouve à six heures sur le bord avant de l\'assiette, manche vers la droite.'
        },
        de: {
          terse: 'Messer, sechs Uhr Rand.',
          balanced: 'Das Messer liegt auf sechs Uhr am Tellerrand.',
          verbose: 'Das Messer liegt auf sechs Uhr am vorderen Tellerrand, der Griff zeigt nach rechts.'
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
          terse: 'Plate directly in front.',
          balanced: 'The plate is centered directly in front of you.',
          verbose: 'Your plate is centered on the table directly in front of your hands at six o\'clock.'
        },
        fr: {
          terse: 'Assiette juste devant.',
          balanced: 'L\'assiette est centrée droit devant vous.',
          verbose: 'Votre assiette est posée au centre juste devant vos mains, à six heures.'
        },
        de: {
          terse: 'Teller direkt vor Ihnen.',
          balanced: 'Der Teller steht zentriert direkt vor Ihnen.',
          verbose: 'Ihr Teller steht mittig direkt vor Ihren Händen auf sechs Uhr.'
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
          terse: 'Peanut butter applied.',
          balanced: 'Peanut butter successfully applied to slice one.',
          verbose: 'Great job, the peanut butter is evenly spread across the first slice of bread.'
        },
        fr: {
          terse: 'Beurre de cacahuète étalé.',
          balanced: 'Beurre de cacahuète appliqué sur la première tranche.',
          verbose: 'Très bien, le beurre de cacahuète est bien étalé sur la première tranche de pain.'
        },
        de: {
          terse: 'Erdnussbutter aufgetragen.',
          balanced: 'Erdnussbutter erfolgreich auf Scheibe eins verteilt.',
          verbose: 'Sehr gut, die Erdnussbutter ist gleichmäßig auf der ersten Brotscheibe verteilt.'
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
          terse: 'Jelly applied.',
          balanced: 'Jelly successfully applied to slice two.',
          verbose: 'Nice, the strawberry jelly is spread on the second slice. Ready to assemble the sandwich.'
        },
        fr: {
          terse: 'Confiture étalée.',
          balanced: 'Confiture appliquée sur la deuxième tranche.',
          verbose: 'Parfait, la confiture est étalée sur la deuxième tranche. Vous pouvez assembler le sandwich.'
        },
        de: {
          terse: 'Marmelade aufgetragen.',
          balanced: 'Marmelade erfolgreich auf Scheibe zwei verteilt.',
          verbose: 'Sehr gut, die Marmelade ist auf der zweiten Scheibe. Sie können das Sandwich zusammensetzen.'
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
          terse: 'Jar is open.',
          balanced: 'The jar is open and upright in front of you.',
          verbose: 'The lid is off and the open jar is sitting upright in front of your hand; ready to dip the knife.'
        },
        fr: {
          terse: 'Pot ouvert.',
          balanced: 'Le pot est ouvert et stable devant vous.',
          verbose: 'Le couvercle est retiré et le pot ouvert est stable devant votre main.'
        },
        de: {
          terse: 'Glas offen.',
          balanced: 'Das Glas ist offen und steht stabil vor Ihnen.',
          verbose: 'Der Deckel ist ab und das offene Glas steht stabil vor Ihrer Hand.'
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
          terse: 'Knife blade facing right.',
          balanced: 'Mind the knife near the edge of the plate.',
          verbose: 'Heads up, the knife is resting near the right edge of the plate with the blade facing away.'
        },
        fr: {
          terse: 'Lame couteau à droite.',
          balanced: 'Attention au couteau près du bord droit.',
          verbose: 'Attention, le couteau repose près du bord droit de l\'assiette, lame orientée vers l\'extérieur.'
        },
        de: {
          terse: 'Messerklinge rechts.',
          balanced: 'Achten Sie auf das Messer am rechten Tellerrand.',
          verbose: 'Hinweis: Das Messer liegt am rechten Tellerrand, die Klinge zeigt nach außen.'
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
          terse: 'Sandwich complete on plate.',
          balanced: 'PB and J sandwich assembled cleanly on your plate.',
          verbose: 'Task complete! Both slices are aligned and your peanut butter and jelly sandwich is ready on the plate.'
        },
        fr: {
          terse: 'Sandwich prêt dans l\'assiette.',
          balanced: 'Sandwich PB&J assemblé proprement dans votre assiette.',
          verbose: 'Tâche terminée ! Les deux tranches sont bien alignées et votre sandwich est prêt dans l\'assiette.'
        },
        de: {
          terse: 'Sandwich fertig auf Teller.',
          balanced: 'PB&J-Sandwich sauber auf Ihrem Teller fertiggestellt.',
          verbose: 'Aufgabe abgeschlossen! Beide Scheiben liegen aufeinander und Ihr Sandwich ist fertig auf dem Teller.'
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
          terse: 'Yes?',
          balanced: 'Listening. What do you need?',
          verbose: 'I am listening. How can I help you with what is in front of you?'
        },
        fr: {
          terse: 'Oui ?',
          balanced: 'Je vous écoute.',
          verbose: 'Je suis à votre écoute. Comment puis-je vous aider ?'
        },
        de: {
          terse: 'Ja?',
          balanced: 'Ich höre zu. Wie kann ich helfen?',
          verbose: 'Ich höre zu. Wobei kann ich Ihnen gerade helfen?'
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
          terse: 'Scanning.',
          balanced: 'Scanning scene, hold your head steady.',
          verbose: 'Scanning the objects in front of you; please hold your head steady for one moment.'
        },
        fr: {
          terse: 'Analyse.',
          balanced: 'Analyse en cours, restez immobile.',
          verbose: 'Analyse de la scène devant vous ; gardez la tête immobile un instant.'
        },
        de: {
          terse: 'Scanne.',
          balanced: 'Szene wird gescannt, Kopf ruhig halten.',
          verbose: 'Ich scanne den Bereich vor Ihnen; bitte halten Sie den Kopf kurz ruhig.'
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
          terse: 'Look slightly lower.',
          balanced: 'Tilt your head slightly downward toward the table.',
          verbose: 'I cannot see the item clearly yet; please tilt your head slightly downward toward the tabletop.'
        },
        fr: {
          terse: 'Regardez plus bas.',
          balanced: 'Inclinez légèrement la tête vers la table.',
          verbose: 'Je ne vois pas encore bien l\'objet ; inclinez légèrement la tête vers le bas.'
        },
        de: {
          terse: 'Etwas tiefer schauen.',
          balanced: 'Neigen Sie den Kopf leicht nach unten.',
          verbose: 'Ich sehe das Objekt noch nicht genau; neigen Sie den Kopf bitte leicht Richtung Tisch.'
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
          terse: 'Turn slightly left.',
          balanced: 'Turn your head slightly to the left.',
          verbose: 'The object is near the left edge of the camera view; turn your head slightly to the left.'
        },
        fr: {
          terse: 'Tournez un peu à gauche.',
          balanced: 'Tournez légèrement la tête vers la gauche.',
          verbose: 'L\'objet est au bord gauche ; tournez légèrement la tête vers la gauche.'
        },
        de: {
          terse: 'Leicht nach links.',
          balanced: 'Drehen Sie den Kopf leicht nach links.',
          verbose: 'Das Objekt ist am linken Rand; drehen Sie den Kopf bitte leicht nach links.'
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
          terse: 'Turn slightly right.',
          balanced: 'Turn your head slightly to the right.',
          verbose: 'The object is near the right edge of the camera view; turn your head slightly to the right.'
        },
        fr: {
          terse: 'Tournez un peu à droite.',
          balanced: 'Tournez légèrement la tête vers la droite.',
          verbose: 'L\'objet est au bord droit ; tournez légèrement la tête vers la droite.'
        },
        de: {
          terse: 'Leicht nach rechts.',
          balanced: 'Drehen Sie den Kopf leicht nach rechts.',
          verbose: 'Das Objekt ist am rechten Rand; drehen Sie den Kopf bitte leicht nach rechts.'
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
          terse: 'Not visible. Scan slowly.',
          balanced: 'Not in frame yet. Scan slowly across the table.',
          verbose: 'I cannot see that object in the camera frame yet. Please scan slowly across the table.'
        },
        fr: {
          terse: 'Non visible. Balayez.',
          balanced: 'Pas encore visible. Balayez lentement la table.',
          verbose: 'Je ne vois pas encore cet objet. Balayez lentement la table avec la tête.'
        },
        de: {
          terse: 'Nicht sichtbar. Scannen.',
          balanced: 'Noch nicht im Bild. Langsam über den Tisch scannen.',
          verbose: 'Ich sehe dieses Objekt noch nicht. Bewegen Sie den Kopf langsam über den Tisch.'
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
