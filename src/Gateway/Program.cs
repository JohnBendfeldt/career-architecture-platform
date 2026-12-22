using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 16 * 1024 * 1024; // 16 MB (allows 15 MB /geo/activities multipart uploads + framing)
});

builder.Services.AddProblemDetails();

builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromDays(365);
    options.IncludeSubDomains = true;
    options.Preload = true;
});

// Add YARP reverse proxy
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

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

// Edge rate limiting on all gateway traffic (120 requests/min per client IP)
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 120,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

// Restrict CORS to explicit allowed origins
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

app.MapGet("/health", () => Results.Ok(new
{
    service = "Gateway",
    status = "Healthy",
    timestamp = DateTime.UtcNow
}));

// Snapshot Gateway's validated CORS headers before YARP strips upstream CORS headers,
// then restore only Gateway's authoritative CORS headers right before response bytes flush.
app.MapReverseProxy(proxyPipeline =>
{
    proxyPipeline.Use(async (context, next) =>
    {
        var gatewayCorsHeaders = new Dictionary<string, Microsoft.Extensions.Primitives.StringValues>(StringComparer.OrdinalIgnoreCase);
        foreach (var headerName in new[]
                 {
                     "Access-Control-Allow-Origin",
                     "Access-Control-Allow-Credentials",
                     "Access-Control-Allow-Headers",
                     "Access-Control-Allow-Methods"
                 })
        {
            if (context.Response.Headers.TryGetValue(headerName, out var values) && values.Count > 0)
            {
                gatewayCorsHeaders[headerName] = values;
            }
        }

        context.Response.OnStarting(() =>
        {
            foreach (var headerName in new[]
                     {
                         "Access-Control-Allow-Origin",
                         "Access-Control-Allow-Credentials",
                         "Access-Control-Allow-Headers",
                         "Access-Control-Allow-Methods"
                     })
            {
                if (gatewayCorsHeaders.TryGetValue(headerName, out var values))
                {
                    context.Response.Headers[headerName] = values;
                }
                else
                {
                    context.Response.Headers.Remove(headerName);
                }
            }

            return Task.CompletedTask;
        });

        await next();
    });
});

app.Run();

public partial class Program { }
