import { FeedViewType } from "@follow/constants"

import { ArticleItemSkeleton } from "./article-item"
import { AudioItemSkeleton } from "./audio-item"
import { CardItemSkeleton } from "./card-item"
import { ListItemSkeleton } from "./list-item"
import { ListViewItemSkeleton } from "./list-view-item"
import { NotificationItemSkeleton } from "./notification-item"
import { PictureItemSkeleton } from "./picture-item-skeleton"
import { SocialMediaItemSkeleton } from "./social-media-item"
import { VideoItemSkeleton } from "./video-item"

const SkeletonItemMap = {
  [FeedViewType.All]: ListItemSkeleton,
  [FeedViewType.Articles]: ArticleItemSkeleton,
  [FeedViewType.SocialMedia]: SocialMediaItemSkeleton,
  [FeedViewType.Pictures]: PictureItemSkeleton,
  [FeedViewType.Videos]: VideoItemSkeleton,
  [FeedViewType.Audios]: AudioItemSkeleton,
  [FeedViewType.Notifications]: NotificationItemSkeleton,
  [FeedViewType.List]: ListViewItemSkeleton,
  [FeedViewType.Card]: CardItemSkeleton,
}

export const getSkeletonItemComponentByView = (view: FeedViewType) => {
  return SkeletonItemMap[view]
}
