import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { getMarketSnapshot, getOptionSnapshot } from "./brapi";
import { getOpcoesNetSnapshot } from "./opcoesNet";
import { getEquitiesOverview } from "./equitiesFeed";
import { runQualityAudit } from "./qualityAudit";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  market: router({
    snapshot: publicProcedure
      .input(z.object({ symbols: z.array(z.string()).min(1).max(20) }))
      .query(({ input }) => getMarketSnapshot(input.symbols)),
    options: publicProcedure
      .input(z.object({ underlying: z.string().min(1).max(12) }))
      .query(({ input }) => getOptionSnapshot(input.underlying)),
    opcoesNet: publicProcedure
      .input(
        z.object({
          underlying: z.string().trim().regex(/^[A-Za-z]{4}[0-9]{1,2}$/, "Ticker B3 inválido"),
          expirationDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").optional(),
        })
      )
      .query(({ input }) => getOpcoesNetSnapshot(input.underlying, input.expirationDate)),
    equitiesOverview: publicProcedure.query(() => getEquitiesOverview()),
    qualityAudit: publicProcedure
      .input(
        z
          .object({
            underlying: z.string().trim().regex(/^[A-Za-z]{4}[0-9]{1,2}$/, "Ticker B3 inválido").optional(),
          })
          .optional()
      )
      .query(({ input }) => runQualityAudit(input?.underlying ?? "VALE3")),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
