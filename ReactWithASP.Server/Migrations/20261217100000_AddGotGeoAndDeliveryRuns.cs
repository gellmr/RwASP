using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ReactWithASP.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddGotGeoAndDeliveryRuns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "GotGeo",
                table: "Addresses",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.Sql(@"
                UPDATE Addresses
                SET GotGeo = 1
                WHERE FormattedAddress IS NOT NULL 
                  AND Latitude IS NOT NULL 
                  AND Longitude IS NOT NULL;
            ");

            migrationBuilder.CreateTable(
                name: "DeliveryRuns",
                columns: table => new
                {
                    ID = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedDate = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ScheduledDate = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    TotalDistanceKm = table.Column<double>(type: "float", nullable: true),
                    TotalDurationMinutes = table.Column<double>(type: "float", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryRuns", x => x.ID);
                });

            migrationBuilder.CreateTable(
                name: "DeliveryRunStops",
                columns: table => new
                {
                    ID = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DeliveryRunID = table.Column<int>(type: "int", nullable: false),
                    OrderID = table.Column<int>(type: "int", nullable: false),
                    SequenceOrder = table.Column<int>(type: "int", nullable: false),
                    DistanceFromPreviousKm = table.Column<double>(type: "float", nullable: true),
                    DurationFromPreviousMinutes = table.Column<double>(type: "float", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryRunStops", x => x.ID);
                    table.ForeignKey(
                        name: "FK_DeliveryRunStops_DeliveryRuns_DeliveryRunID",
                        column: x => x.DeliveryRunID,
                        principalTable: "DeliveryRuns",
                        principalColumn: "ID",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DeliveryRunStops_Orders_OrderID",
                        column: x => x.OrderID,
                        principalTable: "Orders",
                        principalColumn: "ID",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryRunStops_DeliveryRunID",
                table: "DeliveryRunStops",
                column: "DeliveryRunID");

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryRunStops_OrderID",
                table: "DeliveryRunStops",
                column: "OrderID");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DeliveryRunStops");

            migrationBuilder.DropTable(
                name: "DeliveryRuns");

            migrationBuilder.DropColumn(
                name: "GotGeo",
                table: "Addresses");
        }
    }
}
