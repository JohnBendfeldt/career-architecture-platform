using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using CareerPlatform.Geo.Models;
using CareerPlatform.Geo.Services;
using Dynastream.Fit;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Xunit;
using FitDateTime = Dynastream.Fit.DateTime;
using SysDateTime = System.DateTime;

namespace CareerPlatform.Geo.Tests;

public class GeoIntegrationAndPrivacyTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public GeoIntegrationAndPrivacyTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    private static byte[] CreateSyntheticFitBytes()
    {
        const double DegreeToSemicircle = 2147483648.0 / 180.0;
        const double StartLat = 30.27470; // Public Downtown Austin / Texas Capitol coordinates
        const double StartLon = -97.74040;
        var startUtc = new SysDateTime(2026, 9, 1, 13, 0, 0, DateTimeKind.Utc);

        using var ms = new MemoryStream();
        var encoder = new Encode(ProtocolVersion.V20);
        encoder.Open(ms);

        var fileId = new FileIdMesg();
        fileId.SetType(Dynastream.Fit.File.Activity);
        fileId.SetManufacturer(Manufacturer.Garmin);
        fileId.SetProduct(3992);
        fileId.SetTimeCreated(new FitDateTime(startUtc));
        encoder.Write(fileId);

        for (int i = 0; i < 25; i++)
        {
            var lat = StartLat + (i * 0.00135);
            var lon = StartLon + (i * 0.00025);
            var record = new RecordMesg();
            record.SetPositionLat((int)Math.Round(lat * DegreeToSemicircle));
            record.SetPositionLong((int)Math.Round(lon * DegreeToSemicircle));
            record.SetEnhancedAltitude(150.0f + (i * 3.5f));
            record.SetTimestamp(new FitDateTime(startUtc.AddMinutes(i * 2)));
            encoder.Write(record);
        }

        var session = new SessionMesg();
        session.SetTotalDistance(3800.0f);
        session.SetTotalAscent(84);
        encoder.Write(session);

        encoder.Close();
        return ms.ToArray();
    }

    private static double HaversineMeters(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6_371_000.0;
        var dLat = (lat2 - lat1) * Math.PI / 180.0;
        var dLon = (lon2 - lon1) * Math.PI / 180.0;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return R * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }

    [Fact]
    public async Task HealthAndRidesEndpoints_ReturnExpectedPayloads_AndSecurityHeaders()
    {
        var healthRes = await _client.GetAsync("/geo/health");
        Assert.Equal(HttpStatusCode.OK, healthRes.StatusCode);
        Assert.Equal("nosniff", healthRes.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", healthRes.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("0", healthRes.Headers.GetValues("X-XSS-Protection").Single());
        Assert.Equal("strict-origin-when-cross-origin", healthRes.Headers.GetValues("Referrer-Policy").Single());
        Assert.Contains("geolocation=()", healthRes.Headers.GetValues("Permissions-Policy").Single());

        var ridesRes = await _client.GetAsync("/geo/rides");
        Assert.Equal(HttpStatusCode.OK, ridesRes.StatusCode);
        var rides = await ridesRes.Content.ReadFromJsonAsync<List<RideSummary>>();
        Assert.NotNull(rides);
        Assert.Equal(7, rides.Count);

        var singleRes = await _client.GetAsync($"/geo/rides/{rides[0].Id}");
        Assert.Equal(HttpStatusCode.OK, singleRes.StatusCode);

        var missingRes = await _client.GetAsync("/geo/rides/non-existent-ride-id");
        Assert.Equal(HttpStatusCode.NotFound, missingRes.StatusCode);

        var sampleRes = await _client.GetAsync("/geo/sample-route");
        Assert.Equal(HttpStatusCode.OK, sampleRes.StatusCode);
    }

    [Fact]
    public void FitParserService_EnforcesResidentialPrivacyGeofenceTrimming()
    {
        var fitBytes = CreateSyntheticFitBytes();

        // Parse once without geofence to obtain the initial coordinate along the synthetic route start
        var unconfiguredParser = new FitParserService(new ConfigurationBuilder().AddInMemoryCollection().Build());
        using var rawStream = new MemoryStream(fitBytes);
        var untrimmed = unconfiguredParser.ParseFitStream(rawStream, "Synthetic_Austin_Loop.fit");
        Assert.NotEmpty(untrimmed.Points);

        var originLat = untrimmed.Points[0].Lat;
        var originLon = untrimmed.Points[0].Lon;
        const double radiusMeters = 550.0;

        var geofenceConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Geo:PrivacyLat"] = originLat.ToString(CultureInfo.InvariantCulture),
                ["Geo:PrivacyLon"] = originLon.ToString(CultureInfo.InvariantCulture),
                ["Geo:PrivacyRadiusM"] = radiusMeters.ToString(CultureInfo.InvariantCulture)
            })
            .Build();

        var geofencedParser = new FitParserService(geofenceConfig);
        using var secondStream = new MemoryStream(fitBytes);
        var trimmed = geofencedParser.ParseFitStream(secondStream, "Synthetic_Austin_Loop.fit");

        Assert.NotEmpty(trimmed.Points);
        Assert.All(trimmed.Points, pt =>
        {
            var dist = HaversineMeters(pt.Lat, pt.Lon, originLat, originLon);
            Assert.True(dist >= radiusMeters, $"Expected point >= {radiusMeters}m from geofence center, got {dist:F1}m");
        });
        Assert.All(trimmed.Annotations, ann =>
        {
            var dist = HaversineMeters(ann.Lat, ann.Lon, originLat, originLon);
            Assert.True(dist >= radiusMeters, $"Expected annotation >= {radiusMeters}m from geofence center, got {dist:F1}m");
        });
    }

    [Fact]
    public void FitParserService_HandlesCorruptedBinaryStreamGracefully()
    {
        var parser = new FitParserService(new ConfigurationBuilder().AddInMemoryCollection().Build());
        using var corruptStream = new MemoryStream(new byte[] { 14, 16, 0, 0, 0, 0, 0, 0, (byte)'.', (byte)'F', (byte)'I', (byte)'T', 0xFF, 0xFE, 0xFD });
        var telemetry = parser.ParseFitStream(corruptStream, "Corrupt_Test_Ride.fit");

        Assert.Equal("Corrupt Test Ride", telemetry.ActivityName);
        Assert.Empty(telemetry.Points);
    }

    [Fact]
    public async Task UploadActivitiesEndpoint_ValidatesMultipartExtensionMagicBytes_AndParsesRealFitFile()
    {
        // 1. Non-multipart JSON -> 400
        var jsonRes = await _client.PostAsJsonAsync("/geo/activities", new { file = "invalid" });
        Assert.Equal(HttpStatusCode.BadRequest, jsonRes.StatusCode);

        // 2. Wrong file extension (.gpx) -> 400
        using (var wrongExtForm = new MultipartFormDataContent())
        {
            var bytes = new ByteArrayContent(Encoding.UTF8.GetBytes("0123456789ABCDEF0123456789"));
            wrongExtForm.Add(bytes, "file", "route.gpx");
            var res = await _client.PostAsync("/geo/activities", wrongExtForm);
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        }

        // 3. Spoofed .fit extension without .FIT binary header signature -> 400
        using (var spoofedForm = new MultipartFormDataContent())
        {
            var spoofBytes = new ByteArrayContent(Encoding.UTF8.GetBytes("NOT_A_GARMIN_FIT_BINARY_HEADER_PAYLOAD"));
            spoofedForm.Add(spoofBytes, "file", "spoofed.fit");
            var res = await _client.PostAsync("/geo/activities", spoofedForm);
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            var err = await res.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Contains(".fit binary header signature", err.GetProperty("error").GetString());
        }

        // 4. Valid Garmin .fit binary upload (synthetic route fixture) -> 200 OK
        var fitBytes = CreateSyntheticFitBytes();
        using var validForm = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(fitBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        validForm.Add(fileContent, "file", "Synthetic_Austin_Loop.fit");

        var okRes = await _client.PostAsync("/geo/activities", validForm);
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        var parsed = await okRes.Content.ReadFromJsonAsync<ActivityTelemetry>();
        Assert.NotNull(parsed);
        Assert.Equal("Synthetic Austin Loop", parsed.ActivityName);
        Assert.NotEmpty(parsed.Points);
        Assert.True(parsed.Points.Count <= 1500);
    }

    [Fact]
    public void FitParserService_HonorsCancellationTokenDuringStreamDecode()
    {
        var fitBytes = CreateSyntheticFitBytes();
        var parser = new FitParserService(new ConfigurationBuilder().AddInMemoryCollection().Build());
        using var cts = new CancellationTokenSource();
        cts.Cancel();

        using var ms = new MemoryStream(fitBytes);
        var telemetry = parser.ParseFitStream(ms, "Canceled_Ride.fit", cts.Token);

        Assert.Empty(telemetry.Points);
    }

    [Fact]
    public void FitParserService_TailTrimStopsOutsideRadius_PreservingPostMidRidePointsOutsideGeofence()
    {
        const double DegreeToSemicircle = 2147483648.0 / 180.0;
        const double HomeLat = 30.27470;
        const double HomeLon = -97.74040;
        var startUtc = new SysDateTime(2026, 9, 2, 13, 0, 0, DateTimeKind.Utc);

        // Route: starts at home (2 pts) -> rides far north (3 pts) -> passes briefly by home mid-ride (2 pts)
        // -> rides far south (4 pts) -> finishes far south (outside geofence).
        var coords = new (double Lat, double Lon)[]
        {
            (HomeLat, HomeLon),
            (HomeLat + 0.0005, HomeLon),
            (HomeLat + 0.015, HomeLon),
            (HomeLat + 0.020, HomeLon),
            (HomeLat + 0.018, HomeLon),
            (HomeLat + 0.0004, HomeLon), // mid-ride pass near home (< 500m)
            (HomeLat + 0.0002, HomeLon), // mid-ride pass near home (< 500m)
            (HomeLat - 0.015, HomeLon),  // post mid-ride outside geofence (must be preserved!)
            (HomeLat - 0.020, HomeLon),
            (HomeLat - 0.025, HomeLon),
            (HomeLat - 0.030, HomeLon)
        };

        using var ms = new MemoryStream();
        var encoder = new Encode(ProtocolVersion.V20);
        encoder.Open(ms);

        var fileId = new FileIdMesg();
        fileId.SetType(Dynastream.Fit.File.Activity);
        fileId.SetManufacturer(Manufacturer.Garmin);
        fileId.SetTimeCreated(new FitDateTime(startUtc));
        encoder.Write(fileId);

        for (int i = 0; i < coords.Length; i++)
        {
            var record = new RecordMesg();
            record.SetPositionLat((int)Math.Round(coords[i].Lat * DegreeToSemicircle));
            record.SetPositionLong((int)Math.Round(coords[i].Lon * DegreeToSemicircle));
            record.SetEnhancedAltitude(160f + i);
            record.SetTimestamp(new FitDateTime(startUtc.AddMinutes(i * 3)));
            encoder.Write(record);
        }

        var session = new SessionMesg();
        session.SetTotalDistance(8000f);
        session.SetTotalAscent(50);
        encoder.Write(session);
        encoder.Close();

        var geofenceConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Geo:PrivacyLat"] = HomeLat.ToString(CultureInfo.InvariantCulture),
                ["Geo:PrivacyLon"] = HomeLon.ToString(CultureInfo.InvariantCulture),
                ["Geo:PrivacyRadiusM"] = "500"
            })
            .Build();

        var parser = new FitParserService(geofenceConfig);
        using var readStream = new MemoryStream(ms.ToArray());
        var telemetry = parser.ParseFitStream(readStream, "Mid_Ride_Pass_Through.fit");

        // All 7 exterior points (3 north + 4 south) must be preserved; all 4 interior points must be excluded
        Assert.Equal(7, telemetry.Points.Count);
        Assert.Contains(telemetry.Points, p => p.Lat < HomeLat - 0.025);
        Assert.All(telemetry.Points, p =>
            Assert.True(HaversineMeters(p.Lat, p.Lon, HomeLat, HomeLon) >= 500.0));
    }
}
