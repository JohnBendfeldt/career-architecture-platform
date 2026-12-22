using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace CareerPlatform.Api.Services;

public interface ITokenService
{
    string GenerateGuestToken();
}

public class TokenService : ITokenService
{
    private readonly IConfiguration _config;
    private readonly IHostEnvironment _env;
    private readonly IJwtSigningKeyProvider? _keyProvider;

    public TokenService(
        IConfiguration config,
        IHostEnvironment env,
        IJwtSigningKeyProvider? keyProvider = null)
    {
        _config = config;
        _env = env;
        _keyProvider = keyProvider;
    }

    public string GenerateGuestToken()
    {
        var key = _keyProvider?.SigningKey
            ?? new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
                JwtSigningKeyProvider.ResolveAndValidateSecret(_config, _env)));
        var issuer = _config["Jwt:Issuer"] ?? "CareerPlatform.Api";
        var audience = _config["Jwt:Audience"] ?? "CareerPlatform.Web";
        var expiryHours = int.TryParse(_config["Jwt:ExpiryHours"], out var hours)
            ? Math.Clamp(hours, 1, 168)
            : 24;

        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "guest-recruiter-demo-user"),
            new Claim(ClaimTypes.Name, "Guest Recruiter"),
            new Claim(ClaimTypes.Email, "guest@demo.local"),
            new Claim(ClaimTypes.Role, "guest"),
            new Claim("role", "guest"),
            new Claim("guest_mode", "true"),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(expiryHours),
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
