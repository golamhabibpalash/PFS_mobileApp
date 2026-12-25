#import "AppDelegate.h"

#import <React/RCTBundleURLProvider.h>
#import <Firebase.h>

// iOS 27 SDK: an app built with it must use the scene life cycle, or it stops at
// launch ("UIScene life cycle is required"). React Native 0.73 still builds its
// window in application:didFinishLaunchingWithOptions:, before any scene exists,
// so this scene delegate moves that same screen into the scene's own window.
// Info.plist (UIApplicationSceneManifest) names this class.
@interface SceneDelegate : UIResponder <UIWindowSceneDelegate>
@property (nonatomic, strong) UIWindow *window;
@end

@implementation SceneDelegate

- (void)scene:(UIScene *)scene
    willConnectToSession:(UISceneSession *)session
                 options:(UISceneConnectionOptions *)connectionOptions
{
  if (![scene isKindOfClass:[UIWindowScene class]]) {
    return;
  }
  AppDelegate *app = (AppDelegate *)[UIApplication sharedApplication].delegate;
  UIViewController *root = app.window.rootViewController;
  if (root == nil) {
    return;
  }
  // the launch window keeps no hold on the React screen once it moves
  app.window.rootViewController = nil;
  app.window.hidden = YES;

  UIWindow *window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
  window.rootViewController = root;
  self.window = window;
  // modules that ask the app delegate for its window get the visible one
  app.window = window;
  [window makeKeyAndVisible];
}

@end

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions
{
  // Push notifications for safety alerts. Firebase starts only when
  // GoogleService-Info.plist has been added; without it the app runs as before.
  // (Runs once per launch; [FIRApp defaultApp] is not asked first because it
  // logs an error while Firebase is still unconfigured.)
  if ([[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"] != nil) {
    [FIRApp configure];
  }

  self.moduleName = @"BLPfs";
  // You can add your custom initial props in the dictionary below.
  // They will be passed down to the ViewController used by React Native.
  self.initialProps = @{};

  return [super application:application didFinishLaunchingWithOptions:launchOptions];
}

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self getBundleURL];
}

- (NSURL *)getBundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"index"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}

@end
