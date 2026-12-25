// The parts of a store, and which one an item is in. A plain list of words, so nothing asks
// a model. The family's own corrections win over it (see `sectionFor` in groceries.ts).

export const SECTIONS = [
  "produce",
  "bakery",
  "meat",
  "dairy",
  "pantry",
  "snacks",
  "drinks",
  "frozen",
  "baby",
  "household",
  "health",
  "pets",
  "other",
] as const;
export type Section = (typeof SECTIONS)[number];

/** In the order most stores are walked. */
export const SECTION_NAME: Record<Section, string> = {
  produce: "Fruit and vegetables",
  bakery: "Bakery",
  meat: "Meat, fish and deli",
  dairy: "Dairy and eggs",
  pantry: "Pantry",
  snacks: "Snacks and sweets",
  drinks: "Drinks",
  frozen: "Frozen",
  baby: "Baby",
  household: "Cleaning and paper",
  health: "Health and beauty",
  pets: "Pets",
  other: "Everything else",
};

const WORDS: Record<Exclude<Section, "other">, string> = {
  produce:
    "apple, apricot, artichoke, arugula, asparagus, avocado, banana, basil, bean sprout, beet, bell pepper, berry, blackberry, blueberry, bok choy, broccoli, broccolini, brussels sprout, butternut squash, cabbage, cantaloupe, carrot, cauliflower, celery, chard, cherry, cherry tomato, chive, cilantro, clementine, coleslaw mix, collard, corn on the cob, cranberry, cucumber, dill, eggplant, fennel, fig, fresh herb, fruit, garlic, ginger, grape, grapefruit, green bean, green onion, greens, herb, honeydew, jalapeno, kale, kiwi, leek, lemon, lemongrass, lettuce, lime, mandarin, mango, melon, mint, mushroom, nectarine, onion, orange, oregano, papaya, parsley, parsnip, pea pod, peach, pear, pepper, persimmon, pineapple, plantain, plum, pomegranate, potato, produce, pumpkin, radish, raspberry, rhubarb, romaine, rosemary, sage, salad, salad kit, scallion, serrano, shallot, snap pea, snow pea, spinach, spring mix, sprout, squash, strawberry, sugar snap pea, sweet potato, tangerine, thyme, tofu, tomatillo, tomato, turnip, vegetable, veggie, watercress, watermelon, yam, zucchini, flowers",
  bakery:
    "bagel, baguette, bakery, birthday cake, bread, brioche, bun, burger bun, cake, ciabatta, cornbread, croissant, cupcake, donut, doughnut, english muffin, flatbread, focaccia, hamburger bun, hot dog bun, loaf, muffin, naan, pastry, pie, pita, roll, dinner roll, scone, sourdough, tortilla, wrap, hoagie",
  meat: "bacon, beef, bratwurst, brisket, chicken, chicken breast, chicken thigh, chorizo, cod, cold cut, crab, deli, deli meat, drumstick, duck, fish, fish fillet, ground beef, ground pork, ground turkey, halibut, ham, hot dog, italian sausage, kielbasa, lamb, lobster, lunch meat, meat, meatball, mussel, pastrami, pepperoni, pork, pork chop, pork tenderloin, prosciutto, rib, roast, rotisserie chicken, salami, salmon, sausage, scallop, shrimp, sliced turkey, smoked salmon, steak, tilapia, trout, turkey, tuna steak, veal, wing",
  dairy:
    "almond milk, american cheese, brie, butter, buttermilk, cheddar, cheese, cheese stick, chocolate milk, cottage cheese, cream, cream cheese, creamer, coffee creamer, dairy, egg, egg white, feta, goat cheese, gouda, greek yogurt, half half, heavy cream, kefir, margarine, mascarpone, milk, monterey jack, mozzarella, oat milk, parmesan, provolone, queso fresco, ricotta, shredded cheese, sour cream, soy milk, string cheese, swiss cheese, whipped cream, whipping cream, yogurt, yoghurt, gruyere, orange juice, biscuit dough, cookie dough, pizza dough, crescent roll, hummus, pesto, guacamole",
  pantry:
    "agave, alfredo sauce, almond butter, almond flour, baked bean, baking powder, baking soda, balsamic, barbecue sauce, barley, bbq sauce, bean, beef broth, black bean, black pepper, bouillon, breadcrumb, broth, brown sugar, bulgur, canned corn, canned tomato, canned tuna, canola oil, caper, cereal, chia seed, chicken broth, chicken stock, chickpea, chili bean, chili crisp, chili powder, chocolate chip, cinnamon, cocoa, cocoa powder, coconut milk, coconut oil, condiment, cooking oil, cooking spray, cornmeal, cornstarch, couscous, cumin, curry paste, curry powder, diced tomato, enchilada sauce, extract, fish sauce, flour, food coloring, garlic powder, gnocchi, graham cracker crust, grain, granola, gravy, grits, hoisin, honey, hot sauce, instant noodle, jam, jelly, ketchup, kidney bean, lasagna noodle, lentil, mac cheese, macaroni, maple syrup, marinade, marinara, masa, mayo, mayonnaise, miso, molasses, mustard, noodle, nutella, nutmeg, oat, oatmeal, oil, olive, olive oil, onion powder, orzo, pancake mix, paprika, pasta, pasta sauce, peanut butter, penne, pepper flake, pickle, pie crust, pinto bean, powdered sugar, quinoa, raisin, ramen, ranch, red pepper flake, refried bean, relish, rice, rice vinegar, rice noodle, salad dressing, dressing, salsa, salt, sauce, sea salt, seasoning, sesame oil, soup, soy sauce, spaghetti, spice, sriracha, stock, stuffing, sugar, sun dried tomato, sunflower seed butter, syrup, taco seasoning, taco shell, tahini, tamari, teriyaki sauce, tomato paste, tomato sauce, tuna, turmeric, vanilla, vanilla extract, vegetable broth, vegetable oil, vinegar, walnut, worcestershire, yeast, pecan, coconut flake, dried fruit",
  snacks:
    "almond, applesauce, beef jerky, brownie, brownie mix, candy, cashew, cheez it, chip, chocolate, chocolate bar, cookie, cracker, fruit snack, goldfish, graham cracker, granola bar, gum, gummy, jello, jerky, marshmallow, mixed nut, nut, oreo, peanut, pistachio, popcorn, potato chip, pretzel, protein bar, pudding, rice cake, seaweed snack, snack, snack bar, sunflower seed, sweets, tortilla chip, trail mix, veggie straw, dip, licorice, mint candy",
  drinks:
    "apple juice, beer, beverage, bottled water, champagne, cider, club soda, coconut water, coffee, coffee bean, coffee filter, coffee pod, cold brew, coke, cola, cranberry juice, decaf, diet coke, drink, electrolyte, energy drink, espresso, gatorade, ginger ale, ginger beer, green tea, hot chocolate, hot cocoa, ice tea, iced tea, juice, juice box, k cup, kombucha, la croix, lemonade, lemon juice, lime juice, matcha, mixer, pop, prosecco, protein shake, root beer, seltzer, soda, sparkling water, sports drink, sprite, tea, tea bag, tonic, tonic water, vodka, water, whiskey, wine",
  frozen:
    "chicken nugget, corn dog, dumpling, edamame, egg roll, eggo, fish stick, french fry, frozen, frozen berry, frozen dinner, frozen fruit, frozen pea, frozen pizza, frozen vegetable, frozen waffle, fry, hash brown, ice, ice cream, ice cream bar, ice cream sandwich, ice pop, pea, perogi, pierogi, pizza, pizza roll, popsicle, potsticker, sherbet, sorbet, tater tot, veggie burger, waffle, burrito bowl, gelato",
  baby: "baby, baby cereal, baby food, baby formula, baby lotion, baby oatmeal, baby shampoo, baby wash, baby wipe, bib, bottle nipple, diaper, diaper cream, diaper pail bag, diaper rash cream, food pouch, formula, nursing pad, pacifier, pouch, pull up, puff, swim diaper, teether, teething ring, wipe",
  household:
    "air freshener, all purpose cleaner, aluminum foil, battery, bleach, bowl cleaner, broom, bug spray, candle, charcoal, cleaner, cleaning spray, cling wrap, detergent, dish detergent, dish soap, dishwasher detergent, dishwasher pod, dishwasher tablet, disinfectant, dryer sheet, dustpan, fabric softener, facial tissue, floor cleaner, foil, freezer bag, furnace filter, garbage bag, glass cleaner, glove, glue, kleenex, laundry detergent, laundry pod, laundry soap, light bulb, lightbulb, lighter, lysol, match, mop, napkin, oven cleaner, paper bowl, paper cup, paper plate, paper towel, parchment paper, plastic bag, plastic cup, plastic fork, plastic spoon, plastic wrap, rinse aid, sandwich bag, saran wrap, scrubber, sponge, stain remover, steel wool, straw, swiffer, tape, tinfoil, tissue, toilet bowl cleaner, toilet cleaner, toilet paper, toothpick, tp, trash bag, trash can liner, wax paper, windex, ziploc, ziploc bag, disinfecting wipe, cleaning wipe, clorox wipe",
  health:
    "advil, allergy medicine, allergy pill, aspirin, band aid, bandage, body lotion, body wash, chapstick, cold medicine, condom, conditioner, contact solution, cotton ball, cotton swab, cough drop, cough syrup, dental floss, deodorant, face wash, first aid, floss, hair spray, hair tie, hand sanitizer, hand soap, ibuprofen, lip balm, lotion, makeup, makeup remover, medicine, melatonin, moisturizer, mouthwash, multivitamin, nail polish, ointment, pad, pain reliever, prescription, probiotic, q tip, razor, sanitizer, shampoo, shaving cream, soap, sunblock, sunscreen, supplement, tampon, thermometer, toothbrush, toothpaste, tylenol, vaseline, vitamin",
  pets: "bird seed, cat food, cat litter, cat treat, dog bone, dog chew, dog food, dog treat, fish food, kibble, kitty litter, litter, pet food, pet treat, poop bag, puppy pad, wet food",
};

/** One word without its plural, so "tomatoes" and "tomato" are the same thing. */
function single(word: string): string {
  if (word.length <= 3 || word.endsWith("ss") || word.endsWith("us")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (/(?:oes|shes|ches|xes|sses)$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

const SMALL = new Set(["the", "a", "an", "of", "and", "some", "more", "fresh", "organic"]);

/** A name's words, in order: lower case, no plurals, no punctuation and no small words. */
export function plainWords(name: string): string[] {
  const words = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}%]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(single);
  const main = words.filter((w) => !SMALL.has(w));
  return main.length > 0 ? main : words;
}

const KNOWN = new Map<string, Section>();
let longest = 1;
for (const [section, list] of Object.entries(WORDS) as Array<[Section, string]>) {
  for (const phrase of list.split(", ")) {
    const words = plainWords(phrase);
    longest = Math.max(longest, words.length);
    // "Ice cream" is in one list only. If a phrase is ever in two, the first one counts.
    if (!KNOWN.has(words.join(" "))) KNOWN.set(words.join(" "), section);
  }
}

/** Whether a name ends in something from a store. "Coffee machine" doesn't. */
export function endsInGrocery(name: string): boolean {
  const words = plainWords(name);
  return words.some(
    (_, at) => at >= words.length - longest && KNOWN.has(words.slice(at).join(" ")),
  );
}

/**
 * The section of an item, or null when no word is known. The longest phrase wins, so "peanut
 * butter" isn't butter. Of two as long, the last one does, because "tomato soup" is a soup.
 */
export function builtInSection(name: string): Section | null {
  const words = plainWords(name);
  if (words[0] === "frozen") return "frozen";
  if (words[0] === "canned" || words[0] === "dried") return "pantry";
  for (let size = Math.min(longest, words.length); size > 0; size--) {
    for (let at = words.length - size; at >= 0; at--) {
      const found = KNOWN.get(words.slice(at, at + size).join(" "));
      if (found) return found;
    }
  }
  return null;
}
