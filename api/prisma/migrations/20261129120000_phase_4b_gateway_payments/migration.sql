-- AlterTable
ALTER TABLE "gateway_subscriptions" ADD COLUMN     "amount_paise" INTEGER NOT NULL,
ADD COLUMN     "branch_id" INTEGER NOT NULL,
ADD COLUMN     "cgst_paise" INTEGER NOT NULL,
ADD COLUMN     "created_by" INTEGER,
ADD COLUMN     "paid_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "selling_price_paise" INTEGER NOT NULL,
ADD COLUMN     "sgst_paise" INTEGER NOT NULL,
ADD COLUMN     "short_url" TEXT,
ADD COLUMN     "total_count" INTEGER NOT NULL;

-- CreateTable
CREATE TABLE "payment_orders" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "client_id" INTEGER NOT NULL,
    "subscription_id" INTEGER,
    "plan_id" INTEGER,
    "purpose" TEXT NOT NULL,
    "receipt" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "selling_price_paise" INTEGER NOT NULL DEFAULT 0,
    "discount_paise" INTEGER NOT NULL DEFAULT 0,
    "cgst_paise" INTEGER NOT NULL DEFAULT 0,
    "sgst_paise" INTEGER NOT NULL DEFAULT 0,
    "trainer_id" INTEGER,
    "start_date" DATE,
    "end_date" DATE,
    "gateway_order_id" TEXT,
    "gateway_payment_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'creating',
    "failure_reason" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_receipt_key" ON "payment_orders"("receipt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_gateway_order_id_key" ON "payment_orders"("gateway_order_id");

-- CreateIndex
CREATE INDEX "payment_orders_branch_id_status_idx" ON "payment_orders"("branch_id", "status");

-- CreateIndex
CREATE INDEX "payment_orders_client_id_created_at_idx" ON "payment_orders"("client_id", "created_at");

-- CreateIndex
CREATE INDEX "gateway_subscriptions_branch_id_idx" ON "gateway_subscriptions"("branch_id");

-- CreateIndex
CREATE INDEX "gateway_subscriptions_client_id_idx" ON "gateway_subscriptions"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_gateway_payment_id_key" ON "payments"("gateway_payment_id");
