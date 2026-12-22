using System.Threading.RateLimiting;
using CareerPlatform.Geo.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;

if (args.Contains("--dump-all-rides"))
{
    var geoBaseDir = Directory.Exists(Path.Combine(Directory.GetCurrentDirectory(), "src", "Geo"))
        ? Path.Combine(Directory.GetCurrentDirectory(), "src", "Geo")
        : Directory.GetCurrentDirectory();
    var dumpConfig = new ConfigurationBuilder()
        .SetBasePath(geoBaseDir)
        .AddJsonFile("appsettings.json", optional: true)
        .AddJsonFile("appsettings.Local.json", optional: true)
        .AddEnvironmentVariables()
        .Build();
    var parser = new FitParserService(dumpConfig);
    var rides = parser.GetPreloadedRides();
    var outDir = Path.Combine(Directory.GetCurrentDirectory(), "web", "public", "rides");
    Directory.CreateDirectory(outDir);
    var jsonOptions = new System.Text.Json.JsonSerializerOptions 
    { 
        PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
        WriteIndented = false 
    };

    foreach (var r in rides)
    {
        var ride = parser.GetRideById(r.Id);
        if (ride != null)
        {
            var cleanId = r.Id.TrimEnd('-');
            var filePath = Path.Combine(outDir, $"{cleanId}.json");
            System.IO.File.WriteAllText(filePath, System.Text.Json.JsonSerializer.Serialize(ride, jsonOptions));
            Console.WriteLine($"Dumped {cleanId} -> {filePath}");
        }
    }
    return;
}

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 16 * 1024 * 1024; // 16 MB (allows 15 MB .fit upload + multipart overhead)
});

builder.Services.AddProblemDetails();

builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromDays(365);
    options.IncludeSubDomains = true;
    options.Preload = true;
});

// Register FitParserService
builder.Services.AddScoped<IFitParserService, FitParserService>();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? (builder.Environment.IsDevelopment()
        ? new[]
        {
            "https://johnbendfeldt.com",
            "https://www.johnbendfeldt.com",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5050",
            "http://localhost:3000"
        }
        : new[]
        {
            "https://johnbendfeldt.com",
            "https://www.johnbendfeldt.com"
        });

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowedOrigins", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// Global & telemetry upload rate limiting (partitioned per client IP)
var globalGeoPermitLimit = builder.Environment.IsEnvironment("Testing") ? 1000 : 120;
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = globalGeoPermitLimit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
    options.AddPolicy("GeoUploadLimit", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

const long maxFitUploadBytes = 15 * 1024 * 1024; // 15 MB

// Configure multipart upload limits (up to 15MB for Garmin .fit binary telemetry files)
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = maxFitUploadBytes;
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    var configuredNetworks = builder.Configuration.GetSection("ForwardedHeaders:KnownIPNetworks").Get<string[]>();
    var configuredProxies = builder.Configuration.GetSection("ForwardedHeaders:KnownProxies").Get<string[]>();

    if ((configuredNetworks != null && configuredNetworks.Length > 0) ||
        (configuredProxies != null && configuredProxies.Length > 0))
    {
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
        if (configuredNetworks != null)
        {
            foreach (var cidr in configuredNetworks)
            {
                if (System.Net.IPNetwork.TryParse(cidr, out var network))
                {
                    options.KnownIPNetworks.Add(network);
                }
            }
        }
        if (configuredProxies != null)
        {
            foreach (var proxy in configuredProxies)
            {
                if (System.Net.IPAddress.TryParse(proxy, out var ip))
                {
                    options.KnownProxies.Add(ip);
                }
            }
        }
    }
    else
    {
        options.KnownIPNetworks.Add(new System.Net.IPNetwork(System.Net.IPAddress.Parse("10.0.0.0"), 8));
        options.KnownIPNetworks.Add(new System.Net.IPNetwork(System.Net.IPAddress.Parse("172.16.0.0"), 12));
        options.KnownIPNetworks.Add(new System.Net.IPNetwork(System.Net.IPAddress.Parse("192.168.0.0"), 16));
    }

    if (int.TryParse(builder.Configuration["ForwardedHeaders:ForwardLimit"], out var forwardLimit) && forwardLimit > 0)
    {
        options.ForwardLimit = forwardLimit;
    }
});

var app = builder.Build();

app.UseForwardedHeaders();

app.Use(async (context, next) =>
{
    void ApplyHeaders()
    {
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        context.Response.Headers["X-Frame-Options"] = "DENY";
        context.Response.Headers["X-XSS-Protection"] = "0";
        context.Response.Headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups";
        context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=(), payment=()";
        context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
    }

    context.Response.OnStarting(() =>
    {
        ApplyHeaders();
        return Task.CompletedTask;
    });
    ApplyHeaders();
    await next();
});

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler();
    app.UseHsts();
}

if (!app.Environment.IsDevelopment() && !app.Environment.IsEnvironment("Testing"))
{
    app.UseHttpsRedirection();
}

app.UseCors("AllowedOrigins");
app.UseRateLimiter();

// Health check endpoints
app.MapGet("/health", () => Results.Ok(new
{
    service = "Geo",
    status = "Healthy",
    timestamp = DateTime.UtcNow
}));

app.MapGet("/geo/health", () => Results.Ok(new
{
    service = "Geo",
    status = "Healthy",
    timestamp = DateTime.UtcNow
}));

// Preloaded favorite rides list endpoint
app.MapGet("/geo/rides", (IFitParserService fitParser) =>
{
    var rides = fitParser.GetPreloadedRides();
    return Results.Ok(rides);
});

// Preloaded specific ride by ID
app.MapGet("/geo/rides/{id}", (string id, IFitParserService fitParser) =>
{
    var ride = fitParser.GetRideById(id);
    return ride != null ? Results.Ok(ride) : Results.NotFound(new { error = "Ride not found" });
});

// Sample pre-seeded route endpoint
app.MapGet("/geo/sample-route", (IFitParserService fitParser) =>
{
    var telemetry = fitParser.GetSampleRoute();
    return Results.Ok(telemetry);
});

// Multipart FIT file upload endpoint
app.MapPost("/geo/activities", async (HttpRequest request, IFitParserService fitParser, CancellationToken ct) =>
{
    var bodySizeFeature = request.HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>();
    if (bodySizeFeature is { IsReadOnly: false })
    {
        bodySizeFeature.MaxRequestBodySize = maxFitUploadBytes;
    }

    if (!request.HasFormContentType)
    {
        return Results.BadRequest(new { error = "Request must be multipart/form-data" });
    }

    var form = await request.ReadFormAsync(ct);
    var file = form.Files.GetFile("file") ?? form.Files.FirstOrDefault();

    if (file == null || file.Length < 14 || file.Length > maxFitUploadBytes)
    {
        return Results.BadRequest(new { error = "No valid .fit file uploaded (must be between 14 bytes and 15 MB)." });
    }

    if (!file.FileName.EndsWith(".fit", StringComparison.OrdinalIgnoreCase))
    {
        return Results.BadRequest(new { error = "Invalid file format. Please upload a Garmin binary .fit file." });
    }

    using var stream = file.OpenReadStream();
    var header = new byte[12];
    var bytesRead = await stream.ReadAsync(header.AsMemory(0, 12), ct);
    if (bytesRead < 12 ||
        (header[0] != 12 && header[0] != 14) ||
        header[8] != (byte)'.' ||
        header[9] != (byte)'F' ||
        header[10] != (byte)'I' ||
        header[11] != (byte)'T')
    {
        return Results.BadRequest(new { error = "Invalid Garmin .fit binary header signature." });
    }
    stream.Position = 0;

    var result = fitParser.ParseFitStream(stream, Path.GetFileName(file.FileName), ct);

    return Results.Ok(result);
})
.WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(maxFitUploadBytes))
.RequireRateLimiting("GeoUploadLimit");

app.Run();

public partial class Program { }
