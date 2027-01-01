// The chat's tools for dinners, stores, tags and perks, and for what Cody made that nobody checked.

import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { AMOUNT_MAX, ITEM_MAX, STORE_MAX } from "../../shared/groceries.ts";
import { MADE_KINDS } from "../../shared/made.ts";
import {
  AVOID_MAX,
  cleanCareful,
  EFFORTS,
  INGREDIENTS_MAX,
  MEAL_NAME_MAX,
  realLink,
} from "../../shared/meals.ts";
import { TAG_POINTS_MAX } from "../../shared/points.ts";
import { TAG_COLORS, TAG_NAME_MAX } from "../../shared/tags.ts";
import { PERK_SPANS } from "../../shared/types.ts";
import { keepMade, removeMade, toCheck } from "../check.ts";
import { archiveStore, createStore, listStores, renameStore } from "../groceries.ts";
import { archiveMeal, createMeal, mealById, setAvoid, updateMeal } from "../meals.ts";
import {
  archivePerk,
  balanceOf,
  buyPerk,
  createPerk,
  listPerks,
  offerPerks,
  ownedPerks,
  perkBought,
  perkLibrary,
  perksOffered,
  perkUsed,
  pointsPace,
  // Biome takes a name that starts with "use" for a React hook.
  usePerk as spendPerk,
  updatePerk,
} from "../perks.ts";
import * as repo from "../repo.ts";
import { guarded, id, ToolError, title } from "./toolParts.ts";
import type { ToolContext } from "./tools.ts";

const store = z.string().trim().min(1).max(STORE_MAX);

export function homeTools(ctx: ToolContext) {
  const { db, timezone: tz, notifier, user } = ctx;
  const actor: repo.Actor & { userId: number } = { userId: user.id, via: "cody", from: "chat" };
  const named = (name: string) => ctx.onTool?.(name);

  return [
    tool(
      "save_dinner",
      "Add a dinner that the household makes, or change one from list_dinners with dinner_id. Send only what changes. " +
        "ingredients is the whole list, with an amount only when it is known. minutes is the time it takes. effort is how much work it is. " +
        "careful is what to look out for in it, in a few words. Never say there or anywhere that a food is safe. link is a recipe's address, only one the person gave.",
      {
        dinner_id: id.optional(),
        name: z.string().trim().min(1).max(MEAL_NAME_MAX).optional(),
        ingredients: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(ITEM_MAX),
              amount: z.string().trim().max(AMOUNT_MAX).optional(),
            }),
          )
          .max(INGREDIENTS_MAX)
          .optional(),
        minutes: z.number().int().min(1).max(600).nullable().optional(),
        effort: z.enum(EFFORTS).optional(),
        link: z.string().trim().max(500).nullable().optional(),
        careful: z.string().trim().max(300).nullable().optional(),
      },
      async (args) => {
        named("save_dinner");
        return guarded(() => {
          if (args.link && realLink(args.link) === null) {
            throw new ToolError("That link isn't a web address.");
          }
          const fields = {
            ...(args.name === undefined ? {} : { name: args.name }),
            ...(args.ingredients === undefined
              ? {}
              : {
                  ingredients: args.ingredients.map((i) => ({
                    name: i.name,
                    amount: i.amount ?? "",
                  })),
                }),
            ...(args.minutes === undefined ? {} : { minutes: args.minutes }),
            ...(args.effort === undefined ? {} : { effort: args.effort }),
            ...(args.link === undefined ? {} : { link: args.link || null }),
            ...(args.careful === undefined
              ? {}
              : { careful: args.careful ? cleanCareful(args.careful) : null }),
          };
          if (args.dinner_id !== undefined) return updateMeal(db, actor, args.dinner_id, fields);
          if (!args.name) throw new ToolError("A new dinner needs a name.");
          return createMeal(db, actor, {
            ingredients: [],
            minutes: null,
            effort: "some",
            link: null,
            careful: null,
            ...fields,
            name: args.name,
          });
        });
      },
    ),
    tool(
      "delete_dinner",
      "Remove a dinner from the ones the household makes. It stays on the evenings it is planned for. Only when the person asks to.",
      { dinner_id: id },
      async (args) => {
        named("delete_dinner");
        return guarded(() => {
          const { name } = mealById(db, args.dinner_id);
          archiveMeal(db, actor, args.dinner_id);
          return { removed: name };
        });
      },
    ),
    tool(
      "set_foods_to_avoid",
      "Write what the household doesn't eat, such as for an allergy. foods is the whole text and replaces what is there, " +
        "so read avoid in list_dinners first and keep the rest. Never drop a food unless the person says so.",
      { foods: z.string().trim().max(AVOID_MAX) },
      async (args) => {
        named("set_foods_to_avoid");
        return guarded(() => ({ avoid: setAvoid(db, actor, args.foods) }));
      },
    ),
    tool(
      "change_store",
      "Add a store to the grocery list, or rename one from list_groceries with store_id.",
      { store_id: id.optional(), name: store },
      async (args) => {
        named("change_store");
        return guarded(() =>
          args.store_id === undefined
            ? createStore(db, actor, { name: args.name })
            : renameStore(db, actor, args.store_id, args.name),
        );
      },
    ),
    tool(
      "delete_store",
      "Remove a store from the grocery list. What was on it stays on the list. Only when the person asks to.",
      { store_id: id },
      async (args) => {
        named("delete_store");
        return guarded(() => {
          const name = listStores(db).find((s) => s.id === args.store_id)?.name;
          archiveStore(db, actor, args.store_id);
          return { removed: name };
        });
      },
    ),
    tool(
      "change_tag",
      "Make a tag for chores, or change one from list_tags with tag_id. goes_first puts its chores at the top of the lists and the evening nudge. " +
        "A new tag needs a name. To put a tag on a chore use change_chore.",
      {
        tag_id: id.optional(),
        name: z.string().trim().min(1).max(TAG_NAME_MAX).optional(),
        color: z.enum(TAG_COLORS.map((c) => c.value)).optional(),
        points: z.number().int().min(0).max(TAG_POINTS_MAX).optional(),
        goes_first: z.boolean().optional(),
      },
      async ({ tag_id, goes_first, ...rest }) => {
        named("change_tag");
        return guarded(() => {
          const fields = {
            ...(rest.name === undefined ? {} : { name: rest.name }),
            ...(rest.color === undefined ? {} : { color: rest.color }),
            ...(rest.points === undefined ? {} : { points: rest.points }),
            ...(goes_first === undefined ? {} : { goesFirst: goes_first }),
          };
          if (tag_id !== undefined) return repo.updateTag(db, actor, tag_id, fields);
          if (!rest.name) throw new ToolError("A new tag needs a name.");
          return repo.createTag(db, actor, {
            color: TAG_COLORS[0].value,
            points: 0,
            goesFirst: false,
            ...fields,
            name: rest.name,
          });
        });
      },
    ),
    tool(
      "delete_tag",
      "Remove a tag from every chore that has it. The chores stay. Only when the person asks to.",
      { tag_id: id },
      async (args) => {
        named("delete_tag");
        return guarded(() => {
          const name = repo.listTags(db).find((x) => x.id === args.tag_id)?.name;
          repo.archiveTag(db, actor, args.tag_id);
          return { removed: name };
        });
      },
    ),
    tool(
      "list_to_check",
      "What you made for the household that nobody has looked over yet: areas, chores, plans and facts.",
      {},
      async () => {
        named("list_to_check");
        return guarded(() => {
          const { areas, chores, plans, notes } = toCheck(db, tz, user.id);
          return {
            area: areas.map((a) => ({ id: a.id, name: a.name })),
            chore: chores.map((c) => ({ id: c.id, name: c.title })),
            plan: plans.map((p) => ({ id: p.id, name: p.title })),
            note: notes
              .filter((n) => !n.sensitive)
              .map((n) => ({ id: n.id, name: n.title, says: n.body.slice(0, 300) })),
          };
        });
      },
    ),
    tool(
      "keep_made",
      "The person looked over things from list_to_check and they are right, so the mark goes off them. Only after they said so for each one.",
      {
        items: z
          .array(z.object({ kind: z.enum(MADE_KINDS), id }))
          .min(1)
          .max(200),
      },
      async (args) => {
        named("keep_made");
        return guarded(() => {
          // The person checked it, so it is theirs in the history. asking.ts has them tap for it,
          // because Cody can't call its own work right.
          keepMade(db, { userId: user.id, via: "app" }, tz, args.items);
          return { kept: args.items.length };
        });
      },
    ),
    tool(
      "delete_made",
      "Remove one thing from list_to_check that is wrong. A plan takes its tasks with it, and an area's chores stay.",
      { kind: z.enum(MADE_KINDS), id },
      async (args) => {
        named("delete_made");
        return guarded(() => {
          removeMade(db, actor, tz, args);
          return { removed: true };
        });
      },
    ),
    ...(repo.showsPoints(db, user.id) ? perkTools(ctx, actor, notifier) : []),
  ];
}

/** Only for somebody who turned points and perks on. Nobody else hears of them. */
function perkTools(
  ctx: ToolContext,
  actor: repo.Actor & { userId: number },
  notifier: ToolContext["notifier"],
) {
  const { db, timezone: tz, user } = ctx;
  const named = (name: string) => ctx.onTool?.(name);
  const notify = (work: Promise<unknown>) => {
    work.catch((error) => console.error("Notification failed:", error));
  };
  return [
    tool(
      "list_perks",
      `The perks on sale with their prices in points, what ${user.name} can spend, the perks they own and haven't used, past perks that can go on sale again, and priceGuide, a low and high price for a perk of a day, a week and a month. Never say what anyone else has.`,
      {},
      async () => {
        named("list_perks");
        return guarded(() => ({
          onSale: listPerks(db, tz),
          points: balanceOf(db, user.id),
          owned: ownedPerks(db, user.id),
          // Only the guide. What each person earns would compare them.
          priceGuide: pointsPace(db, tz).priceGuide,
          past: perkLibrary(db, tz).filter((p) => !p.standing),
        }));
      },
    ),
    tool(
      "use_perk",
      `Buy a perk for ${user.name} with what 'buy' and perk_id, or cash in one they own with what 'use' and owned_id. Cody tells the family, so do it only when they ask.`,
      { what: z.enum(["buy", "use"]), perk_id: id.optional(), owned_id: id.optional() },
      async (args) => {
        named("use_perk");
        return guarded(() => {
          if (args.what === "buy") {
            if (args.perk_id === undefined) throw new ToolError("Say which perk, in perk_id.");
            const bought = buyPerk(db, actor, args.perk_id, tz);
            notify(perkBought(db, notifier, bought));
            return bought;
          }
          if (!ownedPerks(db, user.id).some((p) => p.id === args.owned_id)) {
            throw new ToolError("They don't own that one.");
          }
          const used = spendPerk(db, actor, args.owned_id as number);
          notify(perkUsed(db, notifier, used));
          return used;
        });
      },
    ),
    tool(
      "change_perk",
      "Put a perk on sale until somebody retires it, with a title and a price in points, or change one with perk_id. " +
        "With span, it is on sale only today, this week or this month. When they want ideas, suggest a few in words first, priced by priceGuide in list_perks.",
      {
        perk_id: id.optional(),
        title: title.optional(),
        price: z.number().int().min(1).max(10_000).optional(),
        span: z.enum(PERK_SPANS).optional(),
      },
      async (args) => {
        named("change_perk");
        return guarded(() => {
          const known = perkLibrary(db, tz).find((p) => p.id === args.perk_id);
          if (args.perk_id !== undefined && !known) {
            throw new repo.NotFoundError(`No perk ${args.perk_id}`);
          }
          const name = args.title ?? known?.title;
          const price = args.price ?? known?.price;
          if (!name || !price) throw new ToolError("A new perk needs a title and a price.");
          if (args.span) {
            const offer = offerPerks(db, actor, tz, {
              span: args.span,
              items: [{ perkId: args.perk_id ?? null, title: name, price }],
            });
            notify(perksOffered(db, notifier, user.id, offer));
            return offer;
          }
          return args.perk_id === undefined
            ? createPerk(db, actor, { title: name, price })
            : updatePerk(db, actor, args.perk_id, { title: name, price });
        });
      },
    ),
    tool(
      "delete_perk",
      "Retire a perk, so nobody can buy it. People keep the ones they own.",
      { perk_id: id },
      async (args) => {
        named("delete_perk");
        return guarded(() => {
          archivePerk(db, actor, args.perk_id);
          return { retired: true };
        });
      },
    ),
  ];
}
