-- CreateTable
CREATE TABLE "StockCount" (
    "id" BIGSERIAL NOT NULL,
    "machineId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "countedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visitId" TEXT,
    "userEmail" TEXT,

    CONSTRAINT "StockCount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockCount_machineId_productId_countedAt_idx" ON "StockCount"("machineId", "productId", "countedAt");

-- AddForeignKey
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "RestockVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
