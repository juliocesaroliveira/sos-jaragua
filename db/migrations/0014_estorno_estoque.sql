ALTER TABLE "descarte" ADD COLUMN "estornado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "descarte" ADD COLUMN "estornado_por" text;--> statement-breakpoint
ALTER TABLE "descarte" ADD COLUMN "motivo_estorno" text;--> statement-breakpoint
ALTER TABLE "entrada" ADD COLUMN "estornado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entrada" ADD COLUMN "estornado_por" text;--> statement-breakpoint
ALTER TABLE "entrada" ADD COLUMN "motivo_estorno" text;--> statement-breakpoint
ALTER TABLE "saida" ADD COLUMN "estornado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saida" ADD COLUMN "estornado_por" text;--> statement-breakpoint
ALTER TABLE "saida" ADD COLUMN "motivo_estorno" text;--> statement-breakpoint
ALTER TABLE "descarte" ADD CONSTRAINT "descarte_estornado_por_user_id_fk" FOREIGN KEY ("estornado_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrada" ADD CONSTRAINT "entrada_estornado_por_user_id_fk" FOREIGN KEY ("estornado_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saida" ADD CONSTRAINT "saida_estornado_por_user_id_fk" FOREIGN KEY ("estornado_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descarte" ADD CONSTRAINT "descarte_estorno_completo" CHECK (("descarte"."estornado_em" IS NULL) = ("descarte"."motivo_estorno" IS NULL));--> statement-breakpoint
ALTER TABLE "entrada" ADD CONSTRAINT "entrada_estorno_completo" CHECK (("entrada"."estornado_em" IS NULL) = ("entrada"."motivo_estorno" IS NULL));--> statement-breakpoint
ALTER TABLE "saida" ADD CONSTRAINT "saida_estorno_completo" CHECK (("saida"."estornado_em" IS NULL) = ("saida"."motivo_estorno" IS NULL));